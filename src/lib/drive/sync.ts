import { adminDb } from "@/lib/firebase/firestore";
import { revalidateContent } from "@/lib/admin/helpers";
import { SignJWT, jwtVerify } from "jose";
import {
  DriveAuthError, checkFile, getConnection, handleRevoked, listChanges, startPageToken, stopChannel, watchChanges,
  type DriveConnection,
} from "@/lib/drive/api";
import { photosOf, setPhotoUnavailable } from "@/lib/drive/photos";

/**
 * Keeping the public gallery honest when users delete/trash files in THEIR Drive.
 *
 * Three layers (documented in docs/GOOGLE_DRIVE.md):
 *  1. Push: Drive `changes.watch` -> /api/drive/webhook -> processChanges(uid)  (seconds to minutes)
 *  2. Changes API poll: processChanges(uid) from the saved page token
 *  3. Scheduled full reconciliation: reconcileUser(uid) checks every live photo with files.get
 * Google gives NO delivery guarantee for push notifications, so (3) is the safety net.
 */

const now = () => new Date().toISOString();

// ---- webhook authentication: channel token = signed JWT bound to the uid --------------
const key = () => new TextEncoder().encode(`drive-webhook:${process.env.DRIVE_TOKEN_ENCRYPTION_KEY ?? ""}`);
export const signChannelToken = (uid: string) => new SignJWT({ uid }).setProtectedHeader({ alg: "HS256" }).sign(key());
export async function verifyChannelToken(t: string | null): Promise<string | null> {
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, key(), { algorithms: ["HS256"] });
    return typeof payload.uid === "string" ? payload.uid : null;
  } catch {
    return null;
  }
}

/** Full check of every pending/approved photo of one user. Returns how many were unpublished. */
export async function reconcileUser(uid: string): Promise<{ checked: number; unpublished: number; revoked: boolean }> {
  const conn = await getConnection(uid);
  const live = await photosOf(uid, ["pending", "approved"]);
  if (!conn || conn.status !== "connected") {
    // Authorisation is gone: nothing may stay public.
    for (const p of live) await setPhotoUnavailable(p, "revoked");
    return { checked: live.length, unpublished: live.length, revoked: true };
  }
  let unpublished = 0;
  for (const p of live) {
    const r = await checkFile(uid, p.drive_file_id);
    if (r.availability === "revoked") {
      return { checked: live.length, unpublished: unpublished + (await photosOf(uid, ["pending", "approved"])).length, revoked: true };
    }
    if (r.availability !== "available" && r.availability !== "unknown") {
      await setPhotoUnavailable(p, r.availability);
      unpublished++;
    } else if (r.availability === "available") {
      await adminDb.update("destinationPhotos", p.id, { availability: "available", availability_checked_at: now() });
    }
  }
  await adminDb.upsert("driveConnections", uid, { last_checked_at: now() });
  if (unpublished) revalidateContent("destinationPhotos");
  return { checked: live.length, unpublished, revoked: false };
}

/** Incremental: asks Drive what changed since the saved page token (Changes API). */
export async function processChanges(uid: string): Promise<{ changes: number; unpublished: number }> {
  const conn = await getConnection(uid);
  if (!conn || conn.status !== "connected") return { changes: 0, unpublished: 0 };
  try {
    if (!conn.changes_page_token) {
      await adminDb.upsert("driveConnections", uid, { changes_page_token: await startPageToken(uid) });
      return { changes: 0, unpublished: 0 };
    }
    const { changes, nextToken } = await listChanges(uid, conn.changes_page_token);
    const gone = new Set(changes.filter((c) => c.fileId && (c.removed || c.file?.trashed)).map((c) => c.fileId as string));
    let unpublished = 0;
    if (gone.size) {
      for (const p of await photosOf(uid, ["pending", "approved"])) {
        if (gone.has(p.drive_file_id)) {
          const r = await checkFile(uid, p.drive_file_id);
          await setPhotoUnavailable(p, r.availability === "available" || r.availability === "unknown" ? "deleted" : r.availability);
          unpublished++;
        }
      }
    }
    await adminDb.upsert("driveConnections", uid, { changes_page_token: nextToken, last_checked_at: now() });
    if (unpublished) revalidateContent("destinationPhotos");
    return { changes: changes.length, unpublished };
  } catch (e) {
    if (e instanceof DriveAuthError && e.kind === "revoked") return { changes: 0, unpublished: 0 };
    throw e;
  }
}

/** Creates or renews the push channel (max lifetime ~7 days; renewed by the scheduled job). */
export async function ensureChannel(uid: string, siteUrl: string): Promise<DriveConnection["channel"]> {
  const conn = await getConnection(uid);
  if (!conn || conn.status !== "connected") return null;
  const soon = Date.now() + 24 * 3600 * 1000;
  if (conn.channel && conn.channel.expiration > soon) return conn.channel;
  if (conn.channel) await stopChannel(uid, conn.channel);

  const pageToken = conn.changes_page_token ?? (await startPageToken(uid));
  const channelId = crypto.randomUUID();
  const expiration = Date.now() + 6.5 * 24 * 3600 * 1000;
  try {
    const r = await watchChanges(uid, {
      channelId, pageToken, expiration,
      address: `${siteUrl.replace(/\/$/, "")}/api/drive/webhook`,
      token: await signChannelToken(uid),
    });
    const channel = { id: channelId, resource_id: r.resourceId, expiration: Number(r.expiration ?? expiration) };
    await adminDb.upsert("driveConnections", uid, { channel, changes_page_token: pageToken });
    return channel;
  } catch (e) {
    // Push is best-effort (needs a Google-verified HTTPS domain). The scheduled job still runs.
    console.warn("[DRIVE] changes.watch unavailable, relying on scheduled reconciliation:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Entry point for the scheduler: every connected user, in bounded batches. */
export async function reconcileAll(siteUrl: string | null, limit = 200) {
  const conns = await adminDb.list<DriveConnection>("driveConnections", { where: [["status", "==", "connected"]], limit, select: ["status"] });
  const out = { users: conns.length, checked: 0, unpublished: 0, revoked: 0 };
  for (const c of conns) {
    try {
      const r = await reconcileUser(c.id);
      out.checked += r.checked; out.unpublished += r.unpublished; if (r.revoked) out.revoked++;
      if (siteUrl && !r.revoked) await ensureChannel(c.id, siteUrl);
    } catch (e) {
      if (e instanceof DriveAuthError && e.kind === "revoked") { out.revoked++; await handleRevoked(c.id); }
      else console.error("[DRIVE] reconcile failed for", c.id, e instanceof Error ? e.message : e);
    }
  }
  return out;
}
