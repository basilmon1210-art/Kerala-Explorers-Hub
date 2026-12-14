/** Owners may edit/delete their own comment for 24 hours after `created_at`. */
export const COMMENT_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * `createdAt` is the ORIGINAL, immutable creation timestamp. Editing never changes it
 * (only `edited_at`/`updated_at` move), so editing cannot extend the window.
 */
export function isWithinEditWindow(createdAt: string, now: number = Date.now()): boolean {
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && now - t <= COMMENT_EDIT_WINDOW_MS && now >= t;
}
