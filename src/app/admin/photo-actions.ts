"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { audit, errorRedirect, opt, revalidateContent, text } from "@/lib/admin/helpers";
import { DriveAuthError, checkFile, setAnyoneReader } from "@/lib/drive/api";
import { setPhotoUnavailable, type PhotoDoc } from "@/lib/drive/photos";
import { evaluateAutoBadges } from "@/lib/badges/award";
import { createNotification } from "@/services/notificationService";

/**
 * Photo moderation. Staff (admin or moderator) decide whether a community photo is shown; the
 * ORIGINAL FILE IN THE USER'S GOOGLE DRIVE IS NEVER DELETED OR MODIFIED by any of these actions —
 * the only Drive change is switching the "anyone with the link" view permission on or off.
 */

const now = () => new Date().toISOString();
const LIST = "/admin/photos";
/** Moderators work from /moderator (middleware keeps them out of /admin); admins from /admin/photos. */
const returnTo = (fd: FormData) => (fd.get("return_to") === "/moderator" ? "/moderator" : LIST);

async function load(id: string, ret: string): Promise<PhotoDoc> {
  const photo = await adminDb.get<PhotoDoc>("destinationPhotos", id);
  if (!photo) redirect(errorRedirect(ret, "Photo not found"));
  return photo;
}

async function log(staffId: string, photo: PhotoDoc, action: string, extra: Record<string, unknown> = {}) {
  await adminDb.create("moderation", { subject_type: "photo", subject_id: photo.id, reviewed_by: staffId, action, ...extra, created_at: now() });
  await audit(staffId, `photo:${action}`, "destinationPhotos", photo.id, { owner: photo.owner_uid, destination: photo.destination_id, ...extra });
}

const done = (ret: string, status?: string) => {
  revalidatePath(LIST);
  revalidatePath("/moderator");
  revalidateContent("destinationPhotos");
  redirect(status && ret === LIST ? `${LIST}?status=${status}` : ret);
};

export async function approvePhotoAction(fd: FormData): Promise<void> {
  const staff = await requireRole("admin", "moderator");
  const ret = returnTo(fd);
  const photo = await load(text(fd, "id"), ret);
  if (photo.status !== "pending") redirect(errorRedirect(ret, "Only pending photos can be approved"));

  // 1. The file must still exist in the owner's Drive, not trashed, owned by them.
  const check = await checkFile(photo.owner_uid, photo.drive_file_id);
  if (check.availability !== "available") {
    if (check.availability !== "unknown") await setPhotoUnavailable(photo, check.availability);
    redirect(errorRedirect(ret, check.availability === "unknown" ? "Could not reach Google Drive — try again" : "That file is no longer available in the contributor's Drive"));
  }
  // 2. Make it viewable via Drive's own link (the image stays in Drive; we keep no copy).
  try {
    await setAnyoneReader(photo.owner_uid, photo.drive_file_id, true);
  } catch (e) {
    if (e instanceof DriveAuthError) await setPhotoUnavailable(photo, "revoked");
    redirect(errorRedirect(ret, "Could not make the photo viewable. The contributor may need to reconnect Google Drive."));
  }
  await adminDb.update("destinationPhotos", photo.id, {
    status: "approved", availability: "available", reviewed_at: now(), reviewed_by: staff.id,
    rejection_reason: null, removed_by_admin: false, availability_checked_at: now(),
  });
  await log(staff.id, photo, "approved");
  await evaluateAutoBadges(photo.owner_uid).catch((e) => console.error("badge evaluation failed:", e));
  await createNotification({
    userId: photo.owner_uid, type: "suggestion_approved", title: "Photo approved",
    message: "Your destination photo is now live. It stays in your own Google Drive.", link: null,
  });
  done(ret, "pending");
}

export async function rejectPhotoAction(fd: FormData): Promise<void> {
  const staff = await requireRole("admin", "moderator");
  const ret = returnTo(fd);
  const photo = await load(text(fd, "id"), ret);
  const reason = opt(fd, "reason");
  if (!reason) redirect(errorRedirect(ret, "Please give a rejection reason"));
  if (photo.status === "approved") await setAnyoneReader(photo.owner_uid, photo.drive_file_id, false).catch(() => {});
  await adminDb.update("destinationPhotos", photo.id, {
    status: "rejected", reviewed_at: now(), reviewed_by: staff.id, rejection_reason: reason, removed_by_admin: false,
  });
  await log(staff.id, photo, "rejected", { reason });
  await createNotification({
    userId: photo.owner_uid, type: "suggestion_rejected", title: "Photo not accepted",
    message: `Your photo was not accepted. Reason: ${reason}. The file in your Google Drive has not been touched.`, link: null,
  });
  done(ret, "pending");
}

/** Takes a previously approved photo off the website (file in Drive is left alone). */
export async function removePhotoAction(fd: FormData): Promise<void> {
  const staff = await requireRole("admin", "moderator");
  const ret = returnTo(fd);
  const photo = await load(text(fd, "id"), ret);
  if (photo.status !== "approved") redirect(errorRedirect(ret, "Only approved photos can be removed from the site"));
  const reason = opt(fd, "reason") ?? "Removed by a moderator";
  await setAnyoneReader(photo.owner_uid, photo.drive_file_id, false).catch(() => {});
  await adminDb.update("destinationPhotos", photo.id, {
    status: "rejected", removed_by_admin: true, reviewed_at: now(), reviewed_by: staff.id, rejection_reason: reason,
  });
  await log(staff.id, photo, "removed", { reason });
  done(ret, "approved");
}

/** Re-checks Drive. Gone => unavailable; back again (e.g. restored from Trash) => returns to pending review. */
export async function checkPhotoAction(fd: FormData): Promise<void> {
  const staff = await requireRole("admin", "moderator");
  const ret = returnTo(fd);
  const photo = await load(text(fd, "id"), ret);
  const r = await checkFile(photo.owner_uid, photo.drive_file_id);
  if (r.availability === "unknown") redirect(errorRedirect(ret, "Could not reach Google Drive — try again"));
  if (r.availability !== "available") {
    if (photo.status === "pending" || photo.status === "approved" || photo.status === "unavailable") await setPhotoUnavailable(photo, r.availability);
  } else if (photo.status === "unavailable") {
    await adminDb.update("destinationPhotos", photo.id, { status: "pending", availability: "available", availability_checked_at: now() });
  } else {
    await adminDb.update("destinationPhotos", photo.id, { availability: "available", availability_checked_at: now() });
  }
  await log(staff.id, photo, "availability_checked", { result: r.availability });
  done(ret, photo.status);
}
