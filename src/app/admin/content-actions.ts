"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { geohashFor, isValidCoord } from "@/lib/geo/nearby";
import {
  SLUG_RE, audit, bool, checkCoords, csv, errorRedirect, imageUrl, lines, num, opt, revalidateContent,
  slugIsFree, slugify, text,
  saveOrExplain,
} from "@/lib/admin/helpers";
import { createNotification } from "@/services/notificationService";
import type { HotelType, RestaurantType } from "@/types/entities";

/**
 * Admin CRUD for taxonomy (categories, subcategories, districts), destination
 * galleries, hotels, restaurants and business submissions. Every action
 * re-checks the caller's role on the server.
 */

const now = () => new Date().toISOString();

function slugFrom(fd: FormData): string {
  return (text(fd, "slug") || slugify(text(fd, "name"))).toLowerCase();
}

/** Where to go after an action: a same-site /admin path supplied by the form (folder UI), else the page's default. */
function returnTo(fd: FormData, fallback: string): string {
  const r = text(fd, "return_to");
  return /^\/admin\/(folders|categories|subcategories)(\/[A-Za-z0-9_-]+){0,2}$/.test(r) ? r : fallback;
}

function websiteUrl(fd: FormData, k: string): string | null | undefined {
  const v = opt(fd, k);
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined; // invalid
  }
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function saveCategoryAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = opt(fd, "id");
  const back = returnTo(fd, "/admin/categories");
  const name = text(fd, "name");
  const slug = slugFrom(fd);
  if (!name) redirect(errorRedirect(back, "Category name is required"));
  if (!SLUG_RE.test(slug)) redirect(errorRedirect(back, "Slug may contain only lowercase letters, numbers and hyphens"));
  if (!(await slugIsFree("categories", slug, id ?? undefined))) redirect(errorRedirect(back, "That slug is already used"));

  const data = {
    name, slug, description: opt(fd, "description"), icon: opt(fd, "icon"), image: imageUrl(fd, "image"),
    display_order: Math.trunc(num(fd, "display_order") ?? 0), is_active: bool(fd, "is_active"), updated_at: now(),
  };
  await saveOrExplain(back, [data.image], async () => {
    if (id) {
      await adminDb.update("categories", id, data);
      await audit(admin.id, "update", "categories", id, data);
    } else {
      const newId = await adminDb.create("categories", { ...data, created_at: now() });
      await audit(admin.id, "create", "categories", newId, data);
    }
  });
  revalidatePath(back);
  revalidateContent("categories");
  redirect(back);
}

export async function deleteCategoryAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const back = returnTo(fd, "/admin/categories");
  const [dests, subs] = await Promise.all([
    adminDb.count("destinations", { where: [["category_id", "==", id]] }),
    adminDb.count("subcategories", { where: [["category_id", "==", id]] }),
  ]);
  if (dests || subs) redirect(errorRedirect(back, `Cannot delete: ${dests} destination(s) and ${subs} subcategory(ies) still use it. Deactivate it instead.`));
  await adminDb.delete("categories", id);
  await audit(admin.id, "delete", "categories", id);
  revalidatePath(back);
  revalidateContent("categories");
  redirect(back);
}

// ---------------------------------------------------------------------------
// Subcategories
// ---------------------------------------------------------------------------

export async function saveSubcategoryAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = opt(fd, "id");
  const back = returnTo(fd, "/admin/subcategories");
  const name = text(fd, "name");
  const slug = slugFrom(fd);
  const categoryId = text(fd, "category_id");
  if (!name || !categoryId) redirect(errorRedirect(back, "Name and parent category are required"));
  if (!SLUG_RE.test(slug)) redirect(errorRedirect(back, "Slug may contain only lowercase letters, numbers and hyphens"));
  if (!(await adminDb.get("categories", categoryId))) redirect(errorRedirect(back, "Parent category does not exist"));
  if (!(await slugIsFree("subcategories", slug, id ?? undefined))) redirect(errorRedirect(back, "That slug is already used"));

  const data = {
    name, slug, category_id: categoryId, description: opt(fd, "description"), image: imageUrl(fd, "image"),
    display_order: Math.trunc(num(fd, "display_order") ?? 0),
  };
  await saveOrExplain(back, [data.image], async () => {
    if (id) {
      await adminDb.update("subcategories", id, data);
      await audit(admin.id, "update", "subcategories", id, data);
    } else {
      const newId = await adminDb.create("subcategories", { ...data, created_at: now() });
      await audit(admin.id, "create", "subcategories", newId, data);
    }
  });
  revalidatePath(back);
  revalidateContent("subcategories");
  redirect(back);
}

export async function deleteSubcategoryAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const back = returnTo(fd, "/admin/subcategories");
  const used = await adminDb.count("destinations", { where: [["subcategory_id", "==", id]] });
  if (used) redirect(errorRedirect(back, `Cannot delete: ${used} destination(s) still use it.`));
  await adminDb.delete("subcategories", id);
  await audit(admin.id, "delete", "subcategories", id);
  revalidatePath(back);
  revalidateContent("subcategories");
  redirect(back);
}

// ---------------------------------------------------------------------------
// Districts
// ---------------------------------------------------------------------------

export async function saveDistrictAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = opt(fd, "id");
  const back = "/admin/districts";
  const name = text(fd, "name");
  const slug = slugFrom(fd);
  if (!name) redirect(errorRedirect(back, "District name is required"));
  if (!SLUG_RE.test(slug)) redirect(errorRedirect(back, "Slug may contain only lowercase letters, numbers and hyphens"));
  if (!(await slugIsFree("districts", slug, id ?? undefined))) redirect(errorRedirect(back, "That slug is already used"));
  const lat = num(fd, "latitude");
  const lng = num(fd, "longitude");
  const coords = checkCoords(lat, lng);
  if (coords) redirect(errorRedirect(back, coords));

  const data = {
    name, slug, hero_image: imageUrl(fd, "hero_image"), banner_image: imageUrl(fd, "banner_image"),
    description: opt(fd, "description"), history: opt(fd, "history"), culture: opt(fd, "culture"),
    population: opt(fd, "population"), area: opt(fd, "area"), weather: opt(fd, "weather"),
    best_season: opt(fd, "best_season"), nearest_airport: opt(fd, "nearest_airport"),
    nearest_railway: opt(fd, "nearest_railway"), latitude: lat, longitude: lng,
  };
  if (id) {
    await adminDb.update("districts", id, data);
    await audit(admin.id, "update", "districts", id, data);
  } else {
    const newId = await adminDb.create("districts", { ...data, created_at: now() });
    await audit(admin.id, "create", "districts", newId, data);
  }
  revalidatePath(back);
  revalidateContent("districts");
  redirect(back);
}

export async function deleteDistrictAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const back = "/admin/districts";
  const used = await adminDb.count("destinations", { where: [["district_id", "==", id]] });
  if (used) redirect(errorRedirect(back, `Cannot delete: ${used} destination(s) are in this district.`));
  await adminDb.delete("districts", id);
  await audit(admin.id, "delete", "districts", id);
  revalidatePath(back);
  revalidateContent("districts");
  redirect(back);
}

// ---------------------------------------------------------------------------
// Destination gallery
// ---------------------------------------------------------------------------

export async function addGalleryImageAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const destinationId = text(fd, "destination_id");
  const back = `/admin/destinations/${destinationId}`;
  const url = imageUrl(fd, "image_url");
  if (!url) redirect(errorRedirect(back, "Upload an image first"));
  if (!(await adminDb.get("destinations", destinationId))) redirect(errorRedirect("/admin/destinations", "Destination not found"));
  const id = await adminDb.create("destinationGallery", {
    destination_id: destinationId, image_url: url, caption: opt(fd, "caption"),
    uploaded_by: admin.id, approved: true, created_at: now(),
  });
  await audit(admin.id, "create", "destinationGallery", id);
  revalidatePath(back);
  revalidateContent("destinationGallery");
  redirect(back);
}

export async function deleteGalleryImageAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const destinationId = text(fd, "destination_id");
  await adminDb.delete("destinationGallery", id);
  await audit(admin.id, "delete", "destinationGallery", id);
  revalidatePath(`/admin/destinations/${destinationId}`);
  revalidateContent("destinationGallery");
  redirect(`/admin/destinations/${destinationId}`);
}

// ---------------------------------------------------------------------------
// Hotels & restaurants
// ---------------------------------------------------------------------------

const HOTEL_TYPES: HotelType[] = ["hotel", "resort", "homestay", "guesthouse", "other"];
const RESTAURANT_TYPES: RestaurantType[] = ["restaurant", "cafe", "local", "other"];

type Kind = "hotels" | "restaurants";

function businessBase(fd: FormData) {
  const lat = num(fd, "latitude");
  const lng = num(fd, "longitude");
  const hasCoords = isValidCoord(lat, lng);
  const image = imageUrl(fd, "image");
  const gallery = lines(fd, "images").filter((u) => /^https:\/\//.test(u));
  return {
    name: text(fd, "name"),
    slug: slugFrom(fd),
    description: opt(fd, "description"),
    address: opt(fd, "address"),
    latitude: lat,
    longitude: lng,
    // The geohash is ALWAYS derived from the coordinates here, never typed in.
    geohash: hasCoords ? geohashFor(lat as number, lng as number) : null,
    district_id: opt(fd, "district_id"),
    image,
    images: gallery,
    rating: num(fd, "rating"),
    review_count: num(fd, "review_count") === null ? null : Math.trunc(num(fd, "review_count") as number),
    phone: opt(fd, "phone"),
    email: opt(fd, "email"),
    facilities: csv(fd, "facilities"),
    verified: bool(fd, "verified"),
    approval_status: (opt(fd, "approval_status") ?? "pending") as "pending" | "approved" | "rejected",
  };
}

function validateBase(b: ReturnType<typeof businessBase>, website: string | null | undefined): string | null {
  if (!b.name) return "Name is required";
  if (!SLUG_RE.test(b.slug)) return "Slug may contain only lowercase letters, numbers and hyphens";
  if (!["pending", "approved", "rejected"].includes(b.approval_status)) return "Invalid approval status";
  const coords = checkCoords(b.latitude, b.longitude);
  if (coords) return coords;
  if (b.approval_status === "approved" && !b.geohash) return "Approved listings need valid coordinates, or they can never appear near a destination";
  if (b.rating !== null && (b.rating < 0 || b.rating > 5)) return "Rating must be between 0 and 5";
  if (b.review_count !== null && b.review_count < 0) return "Review count cannot be negative";
  if (website === undefined) return "Website must be a valid http(s) URL";
  if (b.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)) return "Email address is not valid";
  return null;
}

async function saveBusiness(kind: Kind, fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = opt(fd, "id");
  const back = `/admin/${kind}`;
  const formPath = id ? `${back}/${id}` : `${back}/new`;
  const base = businessBase(fd);
  const website = websiteUrl(fd, "website");
  let problem = validateBase(base, website);

  let extra: Record<string, unknown>;
  if (kind === "hotels") {
    const t = text(fd, "property_type") as HotelType;
    const price = num(fd, "price_per_night");
    if (!HOTEL_TYPES.includes(t)) problem ??= "Choose a property type";
    if (price !== null && price < 0) problem ??= "Price cannot be negative";
    extra = { property_type: t, price_per_night: price };
  } else {
    const t = text(fd, "restaurant_type") as RestaurantType;
    if (!RESTAURANT_TYPES.includes(t)) problem ??= "Choose a restaurant type";
    extra = { restaurant_type: t, cuisines: csv(fd, "cuisines"), price_range: opt(fd, "price_range"), opening_hours: opt(fd, "opening_hours") };
  }
  if (!problem && !(await slugIsFree(kind, base.slug, id ?? undefined))) problem = "That slug is already used";
  if (problem) redirect(errorRedirect(formPath, problem));

  const data = { ...base, website, ...extra, updated_at: now() };
  if (id) {
    await adminDb.update(kind, id, data);
    await audit(admin.id, "update", kind, id, { name: base.name, approval_status: base.approval_status });
  } else {
    const newId = await adminDb.create(kind, { ...data, created_at: now() });
    await audit(admin.id, "create", kind, newId, { name: base.name });
  }
  revalidatePath(back);
  revalidateContent(kind);
  redirect(back);
}

export async function saveHotelAction(fd: FormData): Promise<void> {
  return saveBusiness("hotels", fd);
}
export async function saveRestaurantAction(fd: FormData): Promise<void> {
  return saveBusiness("restaurants", fd);
}

async function setApproval(kind: Kind, fd: FormData, status: "approved" | "rejected" | "pending"): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const row = await adminDb.get<Record<string, unknown>>(kind, id);
  if (!row) return;
  if (status === "approved" && !row.geohash) redirect(errorRedirect(`/admin/${kind}/${id}`, "Add valid coordinates before approving"));
  await adminDb.update(kind, id, { approval_status: status, updated_at: now() });
  await audit(admin.id, `approval:${status}`, kind, id);
  revalidatePath(`/admin/${kind}`);
  revalidateContent(kind);
}

export async function setHotelApprovalAction(fd: FormData) {
  return setApproval("hotels", fd, text(fd, "status") as "approved" | "rejected" | "pending");
}
export async function setRestaurantApprovalAction(fd: FormData) {
  return setApproval("restaurants", fd, text(fd, "status") as "approved" | "rejected" | "pending");
}

export async function deleteHotelAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  await adminDb.delete("hotels", text(fd, "id"));
  await audit(admin.id, "delete", "hotels", text(fd, "id"));
  revalidatePath("/admin/hotels");
  revalidateContent("hotels");
}
export async function deleteRestaurantAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  await adminDb.delete("restaurants", text(fd, "id"));
  await audit(admin.id, "delete", "restaurants", text(fd, "id"));
  revalidatePath("/admin/restaurants");
  revalidateContent("restaurants");
}

// ---------------------------------------------------------------------------
// Business submissions (users submit -> staff approve/reject)
// ---------------------------------------------------------------------------

/** Accepts a submission: creates a PENDING listing to complete & approve, then opens its edit form. */
export async function acceptBusinessSubmissionAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const s = await adminDb.get<Record<string, any>>("businesses", id);
  if (!s || s.status !== "pending") redirect(errorRedirect("/admin/business-submissions", "Submission not found or already reviewed"));

  const kind: Kind = s.kind === "restaurant" ? "restaurants" : "hotels";
  const ts = now();
  const lat = typeof s.latitude === "number" ? s.latitude : null;
  const lng = typeof s.longitude === "number" ? s.longitude : null;
  const slugBase = slugify(s.name) || "listing";
  const slug = (await slugIsFree(kind, slugBase)) ? slugBase : `${slugBase}-${id.slice(0, 5).toLowerCase()}`;
  const common = {
    name: s.name, slug, description: s.notes ?? null, address: s.address ?? null, latitude: lat, longitude: lng,
    geohash: isValidCoord(lat, lng) ? geohashFor(lat as number, lng as number) : null,
    district_id: null, image: null, images: [], rating: null, review_count: null, phone: s.phone ?? null,
    email: null, website: s.website ?? null, facilities: [], verified: false,
    approval_status: "pending", created_at: ts, updated_at: ts,
  };
  const listingId = await adminDb.create(
    kind,
    kind === "hotels"
      ? { ...common, property_type: "hotel", price_per_night: null }
      : { ...common, restaurant_type: "restaurant", cuisines: [], price_range: null, opening_hours: null },
  );
  await adminDb.update("businesses", id, { status: "approved", reviewed_by: admin.id, listing_id: listingId });
  await adminDb.create("moderation", {
    subject_type: "business", subject_id: id, reviewed_by: admin.id, action: "accepted", listing_id: listingId, created_at: ts,
  });
  await audit(admin.id, "business:accepted", "businesses", id, { listingId });
  await createNotification({
    userId: s.submitted_by, type: "suggestion_approved", title: "Business submission accepted",
    message: `Thanks! "${s.name}" is being reviewed for listing.`, link: null,
  });
  revalidatePath("/admin/business-submissions");
  redirect(`/admin/${kind}/${listingId}`);
}

export async function rejectBusinessSubmissionAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const reason = opt(fd, "reason");
  const s = await adminDb.get<Record<string, any>>("businesses", id);
  if (!s || s.status !== "pending") return;
  await adminDb.update("businesses", id, { status: "rejected", rejection_reason: reason, reviewed_by: admin.id });
  await adminDb.create("moderation", { subject_type: "business", subject_id: id, reviewed_by: admin.id, action: "rejected", rejection_reason: reason, created_at: now() });
  await audit(admin.id, "business:rejected", "businesses", id);
  await createNotification({
    userId: s.submitted_by, type: "suggestion_rejected", title: "Business submission not accepted",
    message: `"${s.name}" was not accepted.${reason ? ` Reason: ${reason}` : ""}`, link: null,
  });
  revalidatePath("/admin/business-submissions");
}
