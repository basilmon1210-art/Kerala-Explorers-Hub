
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024; // what a person may pick; what is UPLOADED is the compressed result

/** Resize (never enlarge) and re-encode as WebP (JPEG fallback). Metadata such as GPS EXIF is dropped by the re-encode. */
export async function compressImage(file: File, maxEdge: number, quality = 0.82): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    for (const type of ["image/webp", "image/jpeg"]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
      if (blob && blob.type === type) return new File([blob], file.name.replace(/\.\w+$/, "") + (type === "image/webp" ? ".webp" : ".jpg"), { type });
    }
  } catch {
    /* unsupported format in this browser: fall through to the original */
  }
  return file;
}

export const CONNECT_MSG = "Connect your Google Drive to upload photos.";
export const driveConnectUrl = (next: string) => `/api/drive/connect?next=${encodeURIComponent(next)}`;

export type UploadResult = { url: string | null; error: string | null; needsConnect?: boolean };

export function validateImage(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return "Only JPEG, PNG, and WebP images are allowed";
  if (file.size > MAX_BYTES) return "Image size must be less than 10MB";
  return null;
}

/** multipart POST with upload progress (fetch cannot report upload progress). */
function post(url: string, form: FormData, onProgress?: (percent: number) => void): Promise<{ status: number; body: Record<string, any> }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => resolve({ status: 0, body: { error: "Network problem while uploading. Check your connection and retry." } });
    xhr.timeout=45000; xhr.ontimeout=xhr.onabort=xhr.onerror;
    xhr.onload = () => {
      let body: Record<string, any> = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON error page */
      }
      resolve({ status: xhr.status, body });
    };
    xhr.send(form);
  });
}

async function uploadPublic(file: File, kind: "avatar" | "story" | "site", onProgress?: (p: number) => void): Promise<UploadResult> {
  const invalid = validateImage(file);
  if (invalid) return { url: null, error: invalid };
  const form = new FormData();
  form.set("file", await compressImage(file, kind === "avatar" ? 512 : 1600));
  form.set("kind", kind);
  const { status, body } = await post("/api/uploads", form, onProgress);
  if (status === 200 && body.url) return { url: body.url as string, error: null };
  if (body.needsConnect) return { url: null, error: CONNECT_MSG, needsConnect: true };
  return { url: null, error: (body.error as string) || "Failed to upload image. Please try again." };
}

/** Site media (admin/staff only). `folder` is kept for API compatibility. */
export const uploadSiteImage = (file: File, _folder: string, onProgress?: (percent: number) => void) => uploadPublic(file, "site", onProgress);
/**
 * Category / subcategory / destination image: committed to GitHub by an administrator (POST /api/admin/images).
 * Compressed in the browser first, so the commit stays small and the site stays fast.
 */
export async function uploadContentImage(file: File, kind: "category" | "subcategory" | "destination", maxEdge: number, onProgress?: (percent: number) => void): Promise<UploadResult> {
  const invalid = validateImage(file);
  if (invalid) return { url: null, error: invalid };
  const form = new FormData();
  form.set("file", await compressImage(file, maxEdge));
  form.set("kind", kind);
  const { status, body } = await post("/api/admin/images", form, onProgress);
  if (status === 200 && body.url) return { url: body.url as string, error: null };
  return { url: null, error: (body.error as string) || "Image upload failed. Please try again." };
}
/** Story cover image. `storyId` is kept for API compatibility. */
export const uploadStoryImage = (file: File, _storyId: string, onProgress?: (percent: number) => void) => uploadPublic(file, "story", onProgress);
/** Profile photo — the server also saves it on the profile. */
export const uploadAvatar = (file: File, onProgress?: (percent: number) => void) => uploadPublic(file, "avatar", onProgress);

/** Private chat photo (sent as a message). */
export async function sendChatPhoto(file: File,submission:string,uid:string, to: string, text: string, onProgress?: (percent: number) => void): Promise<UploadResult> {
  const invalid = validateImage(file);
  if (invalid) return { url: null, error: invalid };
  const form = new FormData();
  form.set("submission",submission);
  form.set("file",file);
  form.set("uid",uid);
  form.set("to", to);
  form.set("text", text);
  const { status, body } = await post("/api/chat/image", form, onProgress);
  if (status === 200) return { url: null, error: null };
  if (body.needsConnect) return { url: null, error: CONNECT_MSG, needsConnect: true };
  return { url: null, error: (body.error as string) || "Could not send the photo. Please try again." };
}
