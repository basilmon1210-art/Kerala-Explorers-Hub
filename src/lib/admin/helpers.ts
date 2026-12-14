import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { adminDb, collectionTag, invalidateCollections } from "@/lib/firebase/firestore";

/** Append-only audit trail (`audit_logs`). Never blocks the action it records. */
export async function audit(
  adminId: string,
  action: string,
  table: string,
  recordId?: string,
  newValue?: unknown,
): Promise<void> {
  try {
    await adminDb.create("audit_logs", {
      admin_id: adminId,
      action,
      table_name: table,
      record_id: recordId ?? null,
      old_value: null,
      new_value: newValue === undefined ? null : JSON.parse(JSON.stringify(newValue)),
      ip_address: null,
      browser: null,
      created_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error("audit log failed:", err);
  }
}

/**
 * Cache invalidation after an admin edit. Public reads are tagged per
 * collection (`fs:<collection>`), so tagging the collections that changed
 * refreshes every cached query that read them; the layout revalidation also
 * drops the pre-rendered HTML of pages built from that data.
 */
export function revalidateContent(...collections: string[]): void {
  for (const c of collections) revalidateTag(collectionTag(c));
  // Shared invalidation is awaited by the Firestore write path.
  void invalidateCollections(collections,false).catch((err) => console.warn("cache invalidation:", err));
  const pagesAffected = collections.some((c) =>
    ["destinations", "categories", "subcategories", "districts", "destinationGallery", "articles", "events", "badges", "userBadges"].includes(c),
  );
  if (pagesAffected) revalidatePath("/", "layout");
}

// ---- form parsing ---------------------------------------------------------

export const text = (fd: FormData, k: string): string => String(fd.get(k) ?? "").trim();
export const opt = (fd: FormData, k: string): string | null => text(fd, k) || null;
export const bool = (fd: FormData, k: string): boolean => {
  const v = fd.get(k);
  return v === "on" || v === "true";
};
/** Number or null; NaN-safe. */
export const num = (fd: FormData, k: string): number | null => {
  const v = text(fd, k);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
export const csv = (fd: FormData, k: string): string[] =>
  text(fd, k).split(",").map((s) => s.trim()).filter(Boolean);
export const lines = (fd: FormData, k: string): string[] =>
  text(fd, k).split("\n").map((s) => s.trim()).filter(Boolean);

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Only https image URLs are accepted from forms (uploader returns Storage URLs). */
export function imageUrl(fd: FormData, k: string): string | null {
  const v = text(fd, k);
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Latitude/longitude pair: both or neither, and in range. Returns an error string if invalid. */
export function checkCoords(lat: number | null, lng: number | null): string | null {
  if (lat === null && lng === null) return null;
  if (lat === null || lng === null) return "Provide both latitude and longitude";
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return "Latitude/longitude out of range";
  if (lat === 0 && lng === 0) return "Coordinates 0,0 are not valid";
  return null;
}

export const errorRedirect = (path: string, message: string) =>
  `${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`;

/** True when no OTHER document in `col` already uses this slug. */
export async function slugIsFree(col: string, slug: string, selfId?: string): Promise<boolean> {
  const rows = await adminDb.list(col, { where: [["slug", "==", slug]], select: ["slug"], limit: 2 });
  return rows.every((r) => r.id === selfId);
}

/**
 * Runs a database write. If it fails after the form's images were already uploaded (GitHub), the administrator is told
 * exactly where the image is, so nothing is silently lost; the upload is also in Audit Logs (action `image_upload`).
 */
export async function saveOrExplain(back: string, images: Array<string | null | undefined>, write: () => Promise<unknown>): Promise<void> {
  try {
    await write();
  } catch (err) {
    const detail = err instanceof Error ? err.message : "unknown error";
    console.error("[ADMIN] save failed after upload:", detail);
    const urls = images.filter(Boolean).join(" , ");
    redirect(errorRedirect(back, `The database could not save this (${detail}). ${urls ? `Your uploaded image is safe at ${urls} — re-open the form and select it again, or paste that link. ` : ""}Nothing else was changed.`));
  }
}
