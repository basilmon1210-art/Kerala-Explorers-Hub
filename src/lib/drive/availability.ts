export type Availability = "available" | "trashed" | "deleted" | "no_access" | "revoked" | "unknown";

export interface DriveMeta {
  trashed?: boolean;
  explicitlyTrashed?: boolean;
  ownedByMe?: boolean;
}

/**
 * Maps a Drive `files.get` outcome to our availability state.
 *  - 200 + trashed            -> "trashed"   (user binned it)
 *  - 404                      -> "deleted"   (permanently deleted, or no longer visible to the app)
 *  - 403 / not ownedByMe      -> "no_access"
 *  - invalid_grant (token)    -> "revoked"   (user removed our access)
 */
export function classifyDrive(r: { status: number; meta?: DriveMeta; authRevoked?: boolean }): Availability {
  if (r.authRevoked) return "revoked";
  if (r.status === 404) return "deleted";
  if (r.status === 401 || r.status === 403) return "no_access";
  if (r.status >= 200 && r.status < 300) {
    if (r.meta?.trashed || r.meta?.explicitlyTrashed) return "trashed";
    if (r.meta?.ownedByMe === false) return "no_access";
    return "available";
  }
  return "unknown"; // 5xx / network: do NOT unpublish on a transient error
}

/** Public thumbnail URL on Drive's own CDN (works only for files shared "anyone with the link"). */
export const driveThumbUrl = (fileId: string, width = 800) =>
  `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`;
