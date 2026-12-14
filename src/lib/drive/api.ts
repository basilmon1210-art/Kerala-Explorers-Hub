import { adminDb } from "@/lib/firebase/firestore";
import { decryptSecret } from "@/lib/drive/crypto";
import { DRIVE_SCOPE } from "@/lib/drive/oauth";
import { classifyDrive, type Availability, type DriveMeta } from "@/lib/drive/availability";
import { markOwnerPhotosUnavailable } from "@/lib/drive/photos";

/**
 * Server-side Google Drive client. Refresh tokens are decrypted only here, in memory, and
 * never leave the server. Test-only endpoint overrides are honoured solely when the Firestore
 * emulator variable is also set.
 */
const emu = () => Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const API = () => (emu() && process.env.GOOGLE_API_BASE) || "https://www.googleapis.com";
export const TOKEN_URL = () => (emu() && process.env.GOOGLE_TOKEN_URL) || "https://oauth2.googleapis.com/token";
const REVOKE_URL = () => (emu() && process.env.GOOGLE_REVOKE_URL) || "https://oauth2.googleapis.com/revoke";
export const AUTH_URL_OVERRIDE = () => (emu() && process.env.GOOGLE_AUTH_URL) || null;

export class DriveAuthError extends Error {
  constructor(public kind: "not_connected" | "revoked" | "not_configured") {
    super(`Drive auth: ${kind}`);
  }
}
export class DriveHttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const driveConfigured = () =>
  Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET && process.env.DRIVE_TOKEN_ENCRYPTION_KEY);

export interface DriveConnection {
  id: string;
  status: "connected" | "revoked";
  refresh_token_enc: string | null;
  scope: string;
  google_email: string | null;
  google_permission_id: string | null;
  folder_id: string | null;
  connected_at: string;
  last_checked_at: string | null;
  changes_page_token: string | null;
  channel: { id: string; resource_id: string; expiration: number } | null;
}

export const getConnection = (uid: string) => adminDb.get<DriveConnection>("driveConnections", uid);

// ---- tokens ------------------------------------------------------------------
const tokens = new Map<string, { token: string; exp: number; connection:string }>();

export async function exchangeCode(p: { code: string; verifier: string; redirectUri: string }) {
  const res = await fetch(TOKEN_URL(), {signal:AbortSignal.timeout(8000),
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: p.code,
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      redirect_uri: p.redirectUri,
      grant_type: "authorization_code",
      code_verifier: p.verifier,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new DriveHttpError(res.status, "Google rejected the authorisation code");
  return (await res.json()) as { access_token: string; refresh_token?: string; scope: string; expires_in: number };
}

export async function accessTokenFor(uid: string): Promise<string> {
  const hit = tokens.get(uid);

  if (!driveConfigured()) throw new DriveAuthError("not_configured");
  const conn = await getConnection(uid);
  if (!conn || conn.status !== "connected" || !conn.refresh_token_enc) throw new DriveAuthError("not_connected");

  if (hit && hit.exp > Date.now() + 30_000 && hit.connection===conn.refresh_token_enc) return hit.token;
  const res = await fetch(TOKEN_URL(), {signal:AbortSignal.timeout(8000),
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      refresh_token: await decryptSecret(conn.refresh_token_enc),
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (body.error === "invalid_grant" || res.status === 400 || res.status === 401) {
      await handleRevoked(uid);
      throw new DriveAuthError("revoked");
    }
    throw new DriveHttpError(res.status, "Token refresh failed");
  }
  const j = (await res.json()) as { access_token: string; expires_in: number };
  if(tokens.size>=256)tokens.delete(tokens.keys().next().value!);
  tokens.set(uid, {connection:conn.refresh_token_enc, token: j.access_token, exp: Date.now() + j.expires_in * 1000 });
  return j.access_token;
}

/** The user withdrew access (or the token died): forget the token and unpublish everything of theirs. */
export async function handleRevoked(uid: string): Promise<void> {
  tokens.delete(uid);
  await adminDb.upsert("driveConnections", uid, { status: "revoked", refresh_token_enc: null, channel: null, last_checked_at: new Date().toISOString() });
  await markOwnerPhotosUnavailable(uid, "revoked");
}

async function call(uid: string, url: string, init: RequestInit = {}, retry = true): Promise<Response> {
  const token = await accessTokenFor(uid);
  const res = await fetch(url, {signal:AbortSignal.timeout(10000), ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (res.status === 401 && retry) {
    tokens.delete(uid);
    return call(uid, url, init, false);
  }
  return res;
}

// ---- operations --------------------------------------------------------------
export async function fetchAbout(accessToken: string): Promise<{ email: string | null; permissionId: string | null }> {
  const res = await fetch(`${API()}/drive/v3/about?fields=user(emailAddress,permissionId)`, {
    headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store",
  });
  if (!res.ok) return { email: null, permissionId: null };
  const j = (await res.json()) as { user?: { emailAddress?: string; permissionId?: string } };
  return { email: j.user?.emailAddress ?? null, permissionId: j.user?.permissionId ?? null };
}

const FOLDER_NAME = "Kerala Explorers Hub";

/** A visible folder in the USER's Drive that holds the photos they submit. */
async function ensureFolder(uid: string): Promise<string> {
  const conn = await getConnection(uid);
  if (conn?.folder_id) {
    const chk = await call(uid, `${API()}/drive/v3/files/${conn.folder_id}?fields=id,trashed`);
    if (chk.ok && !((await chk.json()) as { trashed?: boolean }).trashed) return conn.folder_id;
  }
  const res = await call(uid, `${API()}/drive/v3/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  if (!res.ok) throw new DriveHttpError(res.status, "Could not create the Drive folder");
  const id = ((await res.json()) as { id: string }).id;
  await adminDb.upsert("driveConnections", uid, { folder_id: id });
  return id;
}

/** Uploads the bytes to the USER's own Drive (multipart). Nothing is stored by us. */
export async function uploadImage(uid: string, p: { bytes: Uint8Array; mime: string; name: string; description: string }) {
  const folder = await ensureFolder(uid);
  const boundary = `keh${crypto.randomUUID().replace(/-/g, "")}`;
  const meta = JSON.stringify({ name: p.name, description: p.description, parents: [folder] });
  const enc = new TextEncoder();
  const head = enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${p.mime}\r\n\r\n`);
  const tail = enc.encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + p.bytes.length + tail.length);
  body.set(head, 0); body.set(p.bytes, head.length); body.set(tail, head.length + p.bytes.length);

  const res = await call(uid, `${API()}/upload/drive/v3/files?uploadType=multipart&fields=id,mimeType,size,ownedByMe,trashed`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!res.ok) throw new DriveHttpError(res.status, "Google Drive upload failed");
  return (await res.json()) as { id: string; mimeType: string; size?: string; ownedByMe?: boolean; trashed?: boolean };
}

/** Drive `files.get` → availability. Transient errors yield "unknown" (never unpublish on a blip). */
export async function checkFile(uid: string, fileId: string): Promise<{ availability: Availability; meta?: DriveMeta }> {
  try {
    const res = await call(uid, `${API()}/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,trashed,explicitlyTrashed,ownedByMe`);
    const meta = res.ok ? ((await res.json()) as DriveMeta) : undefined;
    return { availability: classifyDrive({ status: res.status, meta }), meta };
  } catch (e) {
    if (e instanceof DriveAuthError && e.kind === "revoked") return { availability: "revoked" };
    if (e instanceof DriveAuthError) return { availability: "no_access" };
    return { availability: "unknown" };
  }
}

/** Public ("anyone with the link", read-only) on/off. Used only when staff approve / remove a photo. */
export async function setAnyoneReader(uid: string, fileId: string, on: boolean): Promise<void> {
  const f = encodeURIComponent(fileId);
  if (on) {
    const res = await call(uid, `${API()}/drive/v3/files/${f}/permissions?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "anyone", role: "reader", allowFileDiscovery: false }),
    });
    if (!res.ok) throw new DriveHttpError(res.status, "Could not make the photo viewable");
  } else {
    const res = await call(uid, `${API()}/drive/v3/files/${f}/permissions/anyoneWithLink`, { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new DriveHttpError(res.status, "Could not stop sharing the photo");
  }
}

/** Streams the original bytes for STAFF preview only (private, never cached, never stored). */
export async function streamMedia(uid: string, fileId: string): Promise<Response> {
  return call(uid, `${API()}/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
}

// ---- Changes API + push notifications ---------------------------------------------
export async function startPageToken(uid: string): Promise<string> {
  const res = await call(uid, `${API()}/drive/v3/changes/startPageToken`);
  if (!res.ok) throw new DriveHttpError(res.status, "startPageToken failed");
  return ((await res.json()) as { startPageToken: string }).startPageToken;
}

export interface DriveChange { fileId?: string; removed?: boolean; file?: { trashed?: boolean } }

export async function listChanges(uid: string, pageToken: string): Promise<{ changes: DriveChange[]; nextToken: string }> {
  const changes: DriveChange[] = [];
  let token = pageToken;
  for (let i = 0; i < 20; i++) {
    const res = await call(uid, `${API()}/drive/v3/changes?pageToken=${encodeURIComponent(token)}&pageSize=100&fields=nextPageToken,newStartPageToken,changes(fileId,removed,file(trashed))`);
    if (!res.ok) throw new DriveHttpError(res.status, "changes.list failed");
    const j = (await res.json()) as { nextPageToken?: string; newStartPageToken?: string; changes?: DriveChange[] };
    changes.push(...(j.changes ?? []));
    if (j.nextPageToken) token = j.nextPageToken;
    else return { changes, nextToken: j.newStartPageToken ?? token };
  }
  return { changes, nextToken: token };
}

export async function watchChanges(uid: string, p: { channelId: string; address: string; token: string; pageToken: string; expiration: number }) {
  const res = await call(uid, `${API()}/drive/v3/changes/watch?pageToken=${encodeURIComponent(p.pageToken)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: p.channelId, type: "web_hook", address: p.address, token: p.token, expiration: String(p.expiration) }),
  });
  if (!res.ok) throw new DriveHttpError(res.status, "changes.watch failed");
  return (await res.json()) as { resourceId: string; expiration?: string };
}

export async function stopChannel(uid: string, ch: { id: string; resource_id: string }): Promise<void> {
  await call(uid, `${API()}/drive/v3/channels/stop`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: ch.id, resourceId: ch.resource_id }),
  }).catch(() => {});
}

export async function revokeAtGoogle(refreshTokenPlain: string): Promise<void> {
  const res=await fetch(REVOKE_URL(), {signal:AbortSignal.timeout(8000),
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: refreshTokenPlain }),
    cache: "no-store",
  });
  if(!res.ok && res.status!==400) throw new DriveHttpError(res.status,"Token revocation failed");
}

export { DRIVE_SCOPE };
