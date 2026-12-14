import {limited} from "@/lib/limit";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { contributorError } from "@/lib/auth/guards";
import { adminDb, publicDb } from "@/lib/firebase/firestore";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { badgesForUsers } from "@/lib/badges/lookup";
import { MAX_PHOTO_BYTES, extFor, sniffImage } from "@/lib/drive/image";
import { DriveAuthError, DriveHttpError, getConnection, uploadImage } from "@/lib/drive/api";
import { fetchDestinationLocation } from "@/services/destinationService";

const PAGE = 12;
const MAX_PENDING_PER_USER = 5;

/**
 * GET ?destination=<slug>&page=1 — PUBLIC. Only photos with status "approved" (the moderation
 * flow moves a photo to "unavailable" the moment Drive reports it deleted/trashed/revoked).
 * Returns Drive file ids + metadata, never any credential. Cached 5 min and tag-invalidated.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const slug = sp.get("destination") ?? "";
  const page = Math.max(1, Number(sp.get("page")) || 1);
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const dest = await fetchDestinationLocation(slug);
  if (!dest || dest.content_type === "food") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!isFirebaseConfigured) return NextResponse.json({ items: [], total: 0, page, hasMore: false });

  const rows = await publicDb.list<Record<string, any>>("destinationPhotos", {
    where: [["destination_id", "==", dest.id], ["status", "==", "approved"]],
    select: ["owner_uid", "drive_file_id", "caption", "submitted_at", "reviewed_at"],
  });
  rows.sort((a, b) => String(b.reviewed_at ?? b.submitted_at).localeCompare(String(a.reviewed_at ?? a.submitted_at)));
  const slice = rows.slice((page - 1) * PAGE, page * PAGE);
  const owners = [...new Set(slice.map((r) => r.owner_uid as string))];
  const [profiles, badges] = await Promise.all([publicDb.getMany<Record<string, any>>("userProfiles", owners), badgesForUsers(owners)]);
  const profileBy = new Map(profiles.map((p) => [p.id, p]));

  const items = slice.map((r) => {
    const p = profileBy.get(r.owner_uid);
    return {
      id: r.id,
      drive_file_id: r.drive_file_id as string,
      caption: (r.caption as string | null) ?? null,
      submitted_at: r.submitted_at as string,
      contributor: {
        id: r.owner_uid as string,
        name: (p?.full_name as string) || (p?.username as string) || "Community member",
        badges: badges.get(r.owner_uid) ?? [],
      },
    };
  });
  return NextResponse.json(
    { items, total: rows.length, page, hasMore: page * PAGE < rows.length },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}

/**
 * POST multipart {file, caption?, destination} — signed-in ACTIVE users only. The image goes
 * straight into the USER's own Google Drive; this server only validates it and keeps metadata.
 */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in to upload photos." }, { status: 401 });
  const blocked = await contributorError(user.uid);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 403 });

  if(limited("destination-photos:"+user.uid,15))return NextResponse.json({error:"Try again shortly."},{status:429});
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const slug = String(form?.get("destination") ?? "");
  const caption = String(form?.get("caption") ?? "").trim().slice(0, 200) || null;
  if (!form || !(file instanceof File) || !/^[a-z0-9-]{1,120}$/.test(slug)) return NextResponse.json({ error: "Choose a photo to upload." }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "That file is empty." }, { status: 400 });
  if (file.size > MAX_PHOTO_BYTES) return NextResponse.json({ error: "Photos must be 5 MB or smaller." }, { status: 413 });

  const dest = await fetchDestinationLocation(slug);
  if (!dest || dest.content_type === "food") return NextResponse.json({ error: "Photos can only be added to tourist destinations." }, { status: 404 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(bytes); // trust the bytes, not the browser's file.type
  if (!mime) return NextResponse.json({ error: "Only JPEG, PNG or WebP photos are allowed." }, { status: 415 });

  const conn = await getConnection(user.uid);
  if (conn?.status !== "connected") return NextResponse.json({ error: "Connect your Google Drive first.", needsConnect: true }, { status: 409 });

  const pending = await adminDb.count("destinationPhotos", { where: [["owner_uid", "==", user.uid], ["status", "==", "pending"]] });
  if (pending >= MAX_PENDING_PER_USER) return NextResponse.json({ error: `You already have ${MAX_PENDING_PER_USER} photos awaiting review. Please wait for a decision.` }, { status: 429 });

  try {
    const up = await uploadImage(user.uid, {
      bytes, mime,
      name: `kerala-explorers-hub-${slug}-${Date.now()}.${extFor(mime)}`,
      description: `Submitted to Kerala Explorers Hub — ${dest.name}`,
    });
    // Ownership verification: the file must belong to THIS user's Drive and not be trashed.
    if (up.ownedByMe === false || up.trashed) return NextResponse.json({ error: "Drive did not confirm ownership of the file." }, { status: 422 });

    const id = await adminDb.create("destinationPhotos", {
      destination_id: dest.id, owner_uid: user.uid, drive_file_id: up.id, caption, mime_type: mime,
      size_bytes: Number(up.size ?? file.size), status: "pending", availability: "available",
      submitted_at: new Date().toISOString(), reviewed_at: null, reviewed_by: null, rejection_reason: null,
      availability_checked_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, id, status: "pending" });
  } catch (err) {
    if (err instanceof DriveAuthError) {
      return NextResponse.json({ error: err.kind === "revoked" ? "Google Drive access was removed. Please reconnect." : "Connect your Google Drive first.", needsConnect: true }, { status: 409 });
    }
    console.error("[PHOTOS] upload failed:", err instanceof DriveHttpError ? err.status : err);
    return NextResponse.json({ error: "Google Drive upload failed. Please try again." }, { status: 502 });
  }
}
