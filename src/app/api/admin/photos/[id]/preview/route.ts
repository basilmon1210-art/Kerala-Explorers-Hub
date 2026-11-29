import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { DriveAuthError, streamMedia } from "@/lib/drive/api";

/**
 * STAFF-ONLY preview of a submitted photo. Pending photos are private in their owner's Drive, so
 * this streams the bytes using the owner's token (server-side) straight to the moderator's
 * browser: not stored, not cached, never public.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await getSessionProfile();
  const p = session?.profile;
  const staff = p && p.status === "active" && (p.role === "admin" || p.role === "moderator" || p.is_super_admin);
  if (!staff) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await ctx.params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const photo = await adminDb.get<Record<string, any>>("destinationPhotos", id);
  if (!photo) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    const upstream = await streamMedia(photo.owner_uid, photo.drive_file_id);
    if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "File unavailable in Drive" }, { status: 410 });
    return new Response(upstream.body, {
      headers: {
        "Content-Type": ["image/jpeg", "image/png", "image/webp"].includes(photo.mime_type) ? photo.mime_type : "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
      },
    });
  } catch (err) {
    if (err instanceof DriveAuthError) return NextResponse.json({ error: "Owner's Drive access is gone" }, { status: 410 });
    return NextResponse.json({ error: "Preview failed" }, { status: 502 });
  }
}
