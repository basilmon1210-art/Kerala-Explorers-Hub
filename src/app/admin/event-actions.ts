"use server";

import { bindings, imagePath } from "@/lib/discovery/media";
import { hosts, https, trusted } from "@/lib/discovery/calendar";
import { settings } from "@/lib/discovery/plan";
import { collection, runDiscovery } from "@/lib/discovery/run";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import {
  SLUG_RE,
  audit,
  bool,
  errorRedirect,
  imageUrl,
  num,
  opt,
  revalidateContent,
  slugIsFree,
  slugify,
  text,
} from "@/lib/admin/helpers";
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
    title,
    slug,
    description: opt(fd, "description"),
    category,
    district_id: districtId,
    location: opt(fd, "location"),
    cover_image: imageUrl(fd, "cover_image"),
    external_url: link ?? null,
    start_date,
    end_date: end_date && end_date !== start_date ? end_date : null,
    start_time,
    end_time,
    featured: bool(fd, "featured"),
    display_order: Math.trunc(num(fd, "display_order") ?? 0),
    status,
    updated_at: now(),
  };
  if (id) {
    const existing = await editable(id);
    const same = existing.row.image_key && text(fd, "cover_image") === imagePath + existing.row.image_key;
    const change = {
      ...data,
      ...override(existing.row),
      ...(same
        ? { cover_image: existing.row.cover_image }
        : { image_key: null, image_source: null, image_attribution: null, image_license: null }),
    };
    await adminDb.batch([{ op: "update", col: "events", id, version: existing.version, data: change }]);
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
  const existing = await editable(id);
  await adminDb.batch([
    {
      op: "update",
      col: "events",
      id,
      version: existing.version,
      data: { status, updated_at: now(), ...override(existing.row) },
    },
  ]);
  await audit(admin.id, `event:${status}`, "events", id);
  revalidatePath(BACK);
  revalidateContent("events");
}

export async function deleteEventAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const { version, row } = await editable(id);
  const block =
    row.origin_id && row.fingerprint
      ? [{ op: "set" as const, col: "eventBlocks", id, data: { origin_id: row.origin_id, fingerprint: row.fingerprint } }]
      : [];
  await adminDb.batch([{ op: "delete", col: "events", id, version }, ...block]);
  await audit(admin.id, "delete", "events", id);
  revalidatePath(BACK);
  revalidateContent("events");
  redirect(BACK);
}

async function editable(id: string) {
  const existing = await adminDb.versioned("events", id);
  if (!existing || existing.row.cleanup === "pending")
    redirect(errorRedirect(BACK, "Event no longer available for editing"));
  return existing;
}

function override(row: Record<string, unknown>) {
  return row.management === "auto" ? { management: "manual", verification: "admin", pending_key: null } : {};
}

export async function configureEvents(fd: FormData) {
  const admin = await requireRole("admin");
  const allowed = hosts(bindings().EVENT_SOURCE_HOSTS);
  const sources = text(fd, "sources")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!sources.length || sources.length > 10 || sources.some((s) => !trusted(s, allowed)))
    redirect(errorRedirect(BACK, "Enter 1 to 10 approved public HTTPS calendar URLs, one per line."));
  const data = settings(
    {
      enabled: bool(fd, "enabled"),
      sources: sources.map((s) => https(s)!),
      days: Number(text(fd, "days")),
      images: Number(text(fd, "images")),
      searches: bool(fd, "searches") ? 1 : 0,
    },
    allowed,
  );
  await adminDb.upsert(collection, "settings", data);
  await audit(admin.id, "configure", collection, "settings");
  revalidatePath(BACK);
}

export async function runEvents(fd: FormData) {
  const admin = await requireRole("admin");
  const dry = text(fd, "mode") === "preview";
  const { state, stats, failed } = await runDiscovery({ dry });
  if (!dry) {
    await audit(admin.id, "discovery", collection, "run", stats);
    revalidateContent("events");
  }
  revalidatePath(BACK);
  const message =
    state === "skipped"
      ? "Another run is already in progress."
      : (dry ? "Preview only. " : "Run finished. ") +
        Object.entries(stats)
          .map(([key, n]) => n + " " + key)
          .join(", ") +
        ". " +
        failed.length +
        " issues.";
  redirect(BACK + "?result=" + encodeURIComponent(message));
}
