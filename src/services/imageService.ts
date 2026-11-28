import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getClientAuth, getClientStorage } from "@/lib/firebase/client";

/**
 * imageService — image uploads to Firebase Storage (browser only).
 * Access control lives in storage.rules (owner-only writes for story images,
 * admin-only for site media); the checks here are for friendly errors.
 */

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function validate(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return "Only JPEG, PNG, and WebP images are allowed";
  if (file.size > MAX_BYTES) return "Image size must be less than 5MB";
  return null;
}

async function upload(path: string, file: File): Promise<{ url: string | null; error: string | null; path?: string }> {
  const invalid = validate(file);
  if (invalid) return { url: null, error: invalid };
  try {
    const r = ref(getClientStorage(), path);
    await uploadBytes(r, file, { contentType: file.type, cacheControl: "public,max-age=31536000,immutable" });
    return { url: await getDownloadURL(r), error: null, path };
  } catch (err) {
    console.error("Upload error:", err);
    return { url: null, error: "Failed to upload image. Please sign in again and retry." };
  }
}

/** Story images: story-images/{uid}/{storyId}/{timestamp}.{ext} */
export async function uploadStoryImage(file: File, storyId: string) {
  const uid = getClientAuth().currentUser?.uid;
  if (!uid) return { url: null, error: "Please sign in to upload images" };
  return upload(`story-images/${uid}/${storyId}/${Date.now()}.${EXT[file.type] ?? "jpg"}`, file);
}

/** Site media (admin only): media/{folder}/{timestamp}-{rand}.{ext} */
export async function uploadSiteImage(file: File, folder: string) {
  const safe = folder.replace(/[^a-z0-9/_-]/gi, "").slice(0, 60) || "misc";
  const rand = Math.random().toString(36).slice(2, 8);
  return upload(`media/${safe}/${Date.now()}-${rand}.${EXT[file.type] ?? "jpg"}`, file);
}

export async function deleteStoryImage(path: string): Promise<{ success: boolean; error: string | null }> {
  try {
    await deleteObject(ref(getClientStorage(), path));
    return { success: true, error: null };
  } catch (err) {
    console.error("Delete error:", err);
    return { success: false, error: "Failed to delete image" };
  }
}
