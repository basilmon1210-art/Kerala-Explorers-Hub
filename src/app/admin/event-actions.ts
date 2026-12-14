"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { SLUG_RE, audit, bool, errorRedirect, imageUrl, num, opt, revalidateContent, slugIsFree, slugify, text } from "@/lib/admin/helpers";
import { EVENT_CATEGORIES, validateEventDates } from "@/lib/events";

/** "What's New in Kerala" administration. Administrators only; everything is validated here, on the server. */
const BACK = "/admin/events";
const now = () => new Date().toISOString();
const STATUSES = ["draft", "published", "archived"];

function httpsUrl(fd: FormData, k: string): string | null | undefined {
  const v = opt(fd, k);
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.toString() : undefined;
  } catch {
    return undefined; // invalid
  }
}

export async function saveEventAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = opt(fd, "id");
  const title = text(fd, "title");
  const slug = (text(fd, "slug") || slugify(title)).toLowerCase();
  const category = opt(fd, "category");
  const districtId = opt(fd, "district_id");
  const start_date = text(fd, "start_date");
  const end_date = opt(fd, "end_date");
  const start_time = opt(fd, "start_time");
  const end_time = opt(fd, "end_time");
  const status = text(fd, "status") || "draft";
  const link = httpsUrl(fd, "external_url");
  const fail = (m: string) => redirect(errorRedirect(BACK, m));

  if (!title || title.length > 160) fail("Enter an event title (up to 160 characters)");
  if (!SLUG_RE.test(slug)) fail("Slug may contain only lowercase letters, numbers and hyphens");
  if (category && !(EVENT_CATEGORIES as readonly string[]).includes(category)) fail("Choose a category from the list");
  if ((opt(fd, "description") ?? "").length > 1000) fail("Description is limited to 1000 characters");
  if ((opt(fd, "location") ?? "").length > 200) fail("Location is limited to 200 characters");
  if (link === undefined) fail("The booking/information link must be a valid https:// address");
  if (!STATUSES.includes(status)) fail("Invalid status");
  const dateProblem = validateEventDates({ start_date, end_date, start_time, end_time });
  if (dateProblem) fail(dateProblem);
  if (!(await slugIsFree("events", slug, id ?? undefined))) fail("That slug is already used by another event");
  if (districtId && !(await adminDb.get("districts", districtId))) fail("Selected district does not exist");

  const data = {
    title, slug, description: opt(fd, "description"), category, district_id: districtId, location: opt(fd, "location"),
    cover_image: imageUrl(fd, "cover_image"), external_url: link ?? null,
    start_date, end_date: end_date && end_date !== start_date ? end_date : null, start_time, end_time,
    featured: bool(fd, "featured"), display_order: Math.trunc(num(fd, "display_order") ?? 0), status, updated_at: now(),
  };
  if (id) {
    if (!(await adminDb.get("events", id))) fail("That event no longer exists");
    await adminDb.update("events", id, data);
    await audit(admin.id, "update", "events", id, data);
  } else {
    const newId = await adminDb.create("events", { ...data, created_by: admin.id, created_at: now() });
    await audit(admin.id, "create", "events", newId, data);
  }
  revalidatePath(BACK);
  revalidateContent("events");
  redirect(BACK);
}

export async function setEventStatusAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const status = text(fd, "status");
  if (!STATUSES.includes(status)) return;
  await adminDb.update("events", id, { status, updated_at: now() });
  await audit(admin.id, `event:${status}`, "events", id);
  revalidatePath(BACK);
  revalidateContent("events");
}

export async function deleteEventAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  await adminDb.delete("events", id);
  await audit(admin.id, "delete", "events", id);
  revalidatePath(BACK);
  revalidateContent("events");
  redirect(BACK);
}
