import {limited} from "@/lib/limit";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionProfile } from "@/lib/auth";
import { audit } from "@/lib/admin/helpers";
import { GithubUploadError, githubConfig, isUploadKind, uploadImageToGithub, MAX_GITHUB_IMAGE_BYTES } from "@/lib/github/upload";

/**
 * POST multipart {file, kind: category|subcategory|destination} — administrators only (checked here, on the server).
 * Commits the image to the project's GitHub repository and returns its public URL. The token stays on the server.
 */
const NO_STORE = { "Cache-Control": "no-store" };
const err = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE });

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return err("Forbidden", 403);
  const session = await getSessionProfile();
  if (!session) return err("Please sign in.", 401);
  const p = session.profile;
  if (!(p.is_super_admin === true || (p.status === "active" && p.role === "admin"))) return err("Only administrators can upload content images.", 403);

  if(limited("admin/images:"+session.userId,20))return NextResponse.json({error:"Try again shortly."},{status:429});
  let cfg;
  try {
    cfg = githubConfig();
  } catch (e) {
    return err(e instanceof GithubUploadError ? e.message : "GitHub upload is misconfigured.", 500);
  }
  if (!cfg) return err("Image uploads to GitHub are not configured yet (GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPOSITORY).", 503);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind");
  if (!form || !(file instanceof File) || !isUploadKind(kind)) return err("Choose an image to upload.", 400);
  if (file.size > MAX_GITHUB_IMAGE_BYTES) return err("Image is too large (max 2.5 MB after compression).", 413);

  try {
    const out = await uploadImageToGithub(kind, new Uint8Array(await file.arrayBuffer()), cfg);
    // Every uploaded file is traceable here, so an image whose form later failed to save is never lost (Admin → Audit Logs).
    await audit(session.userId, "image_upload", "github", out.path, { url: out.url, kind });
    return NextResponse.json({ ok: true, url: out.url, path: out.path }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof GithubUploadError) return err(e.message, e.status === 429 ? 429 : e.status >= 500 ? 502 : e.status);
    console.error("[GITHUB UPLOAD] failed:", e instanceof Error ? e.message : e);
    return err("Image upload failed. Please try again.", 502);
  }
}
