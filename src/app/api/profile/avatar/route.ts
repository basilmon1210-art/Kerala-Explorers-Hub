import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { contributorError } from "@/lib/auth/guards";
import { firebasePublicConfig } from "@/lib/firebase/config";
import { adminDb, invalidateCollections } from "@/lib/firebase/firestore";

/** Saves the profile photo URL. The browser uploads the file to Storage (avatars/{uid}/…); we only accept that origin/path. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const blocked = await contributorError(user.uid);
  if (blocked) return NextResponse.json({ error: blocked }, { status: 403 });
  const { url } = ((await req.json().catch(() => ({}))) ?? {}) as { url?: unknown };
  const prefix = `https://firebasestorage.googleapis.com/v0/b/${firebasePublicConfig.storageBucket}/o/avatars%2F${user.uid}%2F`;
  if (typeof url !== "string" || !firebasePublicConfig.storageBucket || !url.startsWith(prefix) || url.length > 1500) {
    return NextResponse.json({ error: "Invalid image." }, { status: 400 });
  }
  try {
    await adminDb.upsert("userProfiles", user.uid, { avatar_url: url, updated_at: new Date().toISOString() });
    await invalidateCollections(["userProfiles"]);
    revalidatePath(`/profile/${user.uid}`);
    return NextResponse.json({ ok: true, url }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("avatar:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not save your photo. Please try again." }, { status: 500 });
  }
}
