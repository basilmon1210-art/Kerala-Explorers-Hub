import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { decryptSecret } from "@/lib/drive/crypto";
import { getConnection, revokeAtGoogle, setAnyoneReader, stopChannel } from "@/lib/drive/api";
import { markOwnerPhotosUnavailable, photosOf } from "@/lib/drive/photos";
import { audit, revalidateContent } from "@/lib/admin/helpers";

/**
 * POST — the user disconnects Google Drive. We (1) stop sharing their photos, (2) take them off
 * the site, (3) stop the push channel, (4) revoke the token at Google and (5) delete our copy of it.
 * Their files stay in their Drive untouched.
 */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const conn = await getConnection(user.uid);
  if (conn?.status === "connected" && conn.refresh_token_enc) {
    for (const p of await photosOf(user.uid, ["approved"])) await setAnyoneReader(user.uid, p.drive_file_id, false).catch(() => {});
    for(const media of await adminDb.list("driveMedia",{where:[["owner_uid","==",user.uid]]}))
      await setAnyoneReader(user.uid,media.drive_file_id,false);
    if (conn.channel) await stopChannel(user.uid, conn.channel);
    await revokeAtGoogle(await decryptSecret(conn.refresh_token_enc).catch(() => ""));
  }
  const removed = await markOwnerPhotosUnavailable(user.uid, "revoked");
  await adminDb.delete("driveConnections", user.uid);
  await audit(user.uid, "drive:disconnect", "driveConnections", user.uid, { photos_unpublished: removed });
  revalidateContent("destinationPhotos");
  return NextResponse.json({ ok: true, unpublished: removed });
}
