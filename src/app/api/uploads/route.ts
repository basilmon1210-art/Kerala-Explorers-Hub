import { limited } from "@/lib/limit";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth";
import { contributorError } from "@/lib/auth/guards";
import { extFor, sniffImage } from "@/lib/drive/image";
import { adminDb, invalidateCollections } from "@/lib/firebase/firestore";
import { uploadImage, DriveAuthError, setAnyoneReader } from "@/lib/drive/api";
import { driveThumbUrl } from "@/lib/drive/availability";
import { githubConfig, uploadImageToGithub } from "@/lib/github/upload";

const NO_STORE = { "Cache-Control": "no-store" };
const err = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE });
const KINDS = { avatar: 1048576, story: 3145728, site: 2621440 };
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return err("Forbidden", 403);
  const session = await getSessionProfile();
  const p = session?.profile;
  if (!session || !p) return err("Please sign in to upload images.", 401);
  const blocked = await contributorError(session.userId);
  if (blocked) return err(blocked, 403);

  if (limited("uploads:" + session.userId, 15)) return NextResponse.json({ error: "Try again shortly." }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");

  const kind = String(form?.get("kind") ?? "") as keyof typeof KINDS;
  if (!form || !(file instanceof File) || !Object.hasOwn(KINDS, kind)) return err("Choose an image to upload.", 400);
  const staff = p.status === "active" && (p.role === "admin" || p.is_super_admin);
  if (kind === "site" && !staff) return err("Forbidden", 403);
  const max = KINDS[kind];
  if (file.size === 0) return err("That file is empty.", 400);
  if (file.size > max) return err(`Image is too large (max ${max / 1024 / 1024} MB after compression).`, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(bytes);
  if (!mime) return err("Only JPEG, PNG, and WebP images are allowed.", 415);

  const uid = session.userId;
  try {
    if (kind === "site") {
      const cfg = githubConfig();
      if (!cfg) return err("Configure GitHub image uploads first.", 503);
      const { url } = await uploadImageToGithub("site", bytes, cfg);
      return NextResponse.json({ ok: true, url }, { headers: NO_STORE });
    }
    const photo = await uploadImage(uid, {
      bytes,
      mime,
      name: kind + "-" + crypto.randomUUID() + "." + extFor(mime),
      description: "Kerala Explorers Hub public " + kind,
    });
    await adminDb.create("driveMedia", { owner_uid: uid, drive_file_id: photo.id, kind }, photo.id);
    await setAnyoneReader(uid, photo.id, true);
    const url = driveThumbUrl(photo.id, kind === "avatar" ? 512 : 1600);
    if (kind === "avatar") {
      const prev = await adminDb.get("userProfiles", uid);
      await adminDb.upsert("userProfiles", uid, {
        avatar_url: url,
        avatar_file_id: photo.id,
        avatar_path: null,
        updated_at: new Date().toISOString(),
      });
      await invalidateCollections(["userProfiles"]);
      revalidatePath("/profile/" + uid);
      if (prev?.avatar_file_id && prev.avatar_file_id !== photo.id)
        await setAnyoneReader(uid, prev.avatar_file_id, false).catch(() => {});
    }
    return NextResponse.json({ ok: true, url }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof DriveAuthError) return NextResponse.json({ needsConnect: true }, { status: 409, headers: NO_STORE });
    return err("Image upload failed. Check your connection and permissions.", 502);
  }
}
