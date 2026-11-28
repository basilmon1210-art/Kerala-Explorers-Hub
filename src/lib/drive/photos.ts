import { adminDb } from "@/lib/firebase/firestore";
import { revalidateContent } from "@/lib/admin/helpers";
import type { Availability } from "@/lib/drive/availability";

/**
 * destinationPhotos/{id} holds METADATA ONLY — never image bytes:
 *   destination_id, owner_uid, drive_file_id, caption, mime_type, size_bytes,
 *   status: pending | approved | rejected | unavailable,
 *   availability: available | trashed | deleted | no_access | revoked | unknown,
 *   submitted_at, reviewed_at, reviewed_by, rejection_reason, removed_by_admin,
 *   status_before_unavailable, availability_checked_at
 */
export type PhotoStatus = "pending" | "approved" | "rejected" | "unavailable";

export interface PhotoDoc {
  id: string;
  destination_id: string;
  owner_uid: string;
  drive_file_id: string;
  caption: string | null;
  mime_type: string;
  size_bytes: number;
  status: PhotoStatus;
  availability: Availability;
  submitted_at: string;
  reviewed_at: string | null;
  reviewed_by: string | null;
  rejection_reason: string | null;
  removed_by_admin?: boolean;
  status_before_unavailable?: PhotoStatus | null;
  availability_checked_at?: string | null;
}

const now = () => new Date().toISOString();

/** Stops serving a photo publicly. Idempotent. */
export async function setPhotoUnavailable(photo: Pick<PhotoDoc, "id" | "status">, availability: Availability): Promise<void> {
  if (photo.status === "unavailable") {
    await adminDb.update("destinationPhotos", photo.id, { availability, availability_checked_at: now() });
    return;
  }
  await adminDb.update("destinationPhotos", photo.id, {
    status: "unavailable",
    availability,
    status_before_unavailable: photo.status,
    availability_checked_at: now(),
  });
  revalidateContent("destinationPhotos");
}

export async function photosOf(uid: string, statuses?: PhotoStatus[]): Promise<PhotoDoc[]> {
  const rows = await adminDb.list<PhotoDoc>("destinationPhotos", { where: [["owner_uid", "==", uid]] });
  return statuses ? rows.filter((r) => statuses.includes(r.status)) : rows;
}

/** The owner revoked/disconnected: nothing of theirs may stay public. */
export async function markOwnerPhotosUnavailable(uid: string, availability: Availability): Promise<number> {
  const live = await photosOf(uid, ["pending", "approved"]);
  for (const p of live) await setPhotoUnavailable(p, availability);
  return live.length;
}
