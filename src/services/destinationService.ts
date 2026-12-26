import { dishName, guideKind } from "@/lib/destinations/guide";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { publicDb, type Doc } from "@/lib/firebase/firestore";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { taxonomyMaps } from "@/services/taxonomyService";
import type { Destination, DestinationGalleryItem, DestinationWithRelations } from "@/types/entities";

/**
 * destinationService — destination queries (Firestore).
 *
 * Listing pages need only light "card" fields for every published
 * destination, so ONE projected, cached query (`fetchPublishedCards`) feeds
 * the home page, listings, related items, counts, featured and search —
 * filtering/sorting happens in memory. The detail page fetches the full
 * document by slug. Public reads see only PUBLISHED destinations (enforced
 * again by Firestore Security Rules).
 */

/** Everything except the long free-text fields (description, history, tips...). */
const CARD_FIELDS = [
  "district_id", "category_id", "subcategory_id", "sub_subcategory_id", "name", "slug",
  "short_description", "latitude", "longitude", "address", "tags", "featured", "verified",
  "status", "thumbnail", "cover_image", "rating", "review_count", "view_count",
  "content_type", "created_at", "updated_at",
];

type Card = Doc<Partial<Destination>> & { id: string; name: string; slug: string };

export const fetchPublishedCards = cache(async (): Promise<Card[]> => {
  if (!isFirebaseConfigured) return [];
  try {
    return await publicDb.list<Partial<Destination>>("destinations", {
      where: [["status", "==", "published"]],
      select: CARD_FIELDS,
    }) as Card[];
  } catch (err) {
    unstable_rethrow(err);
    console.warn("fetchPublishedCards:", err instanceof Error ? err.message : err);
    return [];
  }
});

async function withRelations(rows: Array<Doc<Partial<Destination>>>): Promise<DestinationWithRelations[]> {
  const tax = await taxonomyMaps();
  return rows.map((d) => {
    const district = d.district_id ? tax.districts.get(d.district_id) : undefined;
    const category = d.category_id ? tax.categories.get(d.category_id) : undefined;
    const sub = d.subcategory_id ? tax.subcategories.get(d.subcategory_id) : undefined;
    const food = guideKind({ slug: d.slug ?? "", content_type: d.content_type, category }) === "food";
    return {
      // Defaults keep list-card projections type-complete.
      description: null, history: null, tips: [], tags: [], things_to_do: [], ingredients: [],
      preparation: null, origin: null, entry_fee: null, entry_fee_type: null, entry_fee_amount: null,
      opening_hours: null, best_time: null, parking: null, google_maps: null,
      nearest_airport: null, nearest_railway: null, address: null, video: null,
      short_description: null, thumbnail: null, cover_image: null, subcategory_id: null,
      sub_subcategory_id: null, latitude: null, longitude: null,
      rating: 0, review_count: 0, view_count: 0, featured: false, verified: false,
      ...d,
      name: dishName(d.slug ?? "") ?? d.name,
      content_type: food ? "food" : "destination",
      district: !food && district ? { id: district.id, name: district.name, slug: district.slug } : null,
      category: category ? { id: category.id, name: category.name, slug: category.slug, icon: category.icon } : null,
      subcategory: sub ? { id: sub.id, name: sub.name, slug: sub.slug } : null,
    } as DestinationWithRelations;
  });
}

export interface DestinationFilters {
  placesOnly?: boolean;
  districtId?: string;
  categoryId?: string;
  subcategoryId?: string;
  districtSlug?: string;
  categorySlug?: string;
  sortBy?: "rating" | "name" | "views";
  featured?: boolean;
  limit?: number;
}

export async function fetchDestinations(filters: DestinationFilters = {}): Promise<DestinationWithRelations[]> {
  let rows = await fetchPublishedCards();
  if (filters.districtId) rows = rows.filter((d) => d.district_id === filters.districtId);
  if (filters.categoryId) rows = rows.filter((d) => d.category_id === filters.categoryId);
  if (filters.subcategoryId) rows = rows.filter((d) => d.subcategory_id === filters.subcategoryId);
  if (filters.featured !== undefined) rows = rows.filter((d) => Boolean(d.featured) === filters.featured);

  const sorted = [...rows];
  if (filters.sortBy === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
  else if (filters.sortBy === "views") sorted.sort((a, b) => (b.view_count ?? 0) - (a.view_count ?? 0));
  else sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name));

  let results = await withRelations(sorted);
  if (filters.districtId) results = results.filter(d => guideKind(d) !== "food");
  if (filters.placesOnly) results = results.filter(d => guideKind(d) === "place");
  if (filters.districtSlug) results = results.filter((d) => d.district?.slug === filters.districtSlug);
  if (filters.categorySlug) results = results.filter((d) => d.category?.slug === filters.categorySlug);
  return filters.limit ? results.slice(0, filters.limit) : results;
}

export async function fetchDestinationBySlug(slug: string): Promise<DestinationWithRelations | null> {
  if (!isFirebaseConfigured) return null;
  try {
    const [row] = await publicDb.list<Partial<Destination>>("destinations", {
      where: [
        ["slug", "==", slug],
        ["status", "==", "published"],
      ],
      limit: 1,
    });
    if (!row) return null;
    return (await withRelations([row]))[0];
  } catch (err) {
    unstable_rethrow(err);
    console.warn("fetchDestinationBySlug:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Just what the nearby API needs (coordinates + layout type) — a projected, cached
 * query instead of downloading the full destination document.
 */
export async function fetchDestinationLocation(
  slug: string,
): Promise<{ id: string; name: string; latitude: number | null; longitude: number | null; content_type: "destination" | "food" } | null> {
  if (!isFirebaseConfigured) return null;
  try {
    const [row] = await publicDb.list<Partial<Destination>>("destinations", {
      where: [["slug", "==", slug], ["status", "==", "published"]],
      limit: 1,
      select: ["name", "latitude", "longitude", "content_type"],
    });
    if (!row) return null;
    return { id: row.id, name: row.name ?? "", latitude: row.latitude ?? null, longitude: row.longitude ?? null, content_type: row.content_type === "food" || dishName(slug) ? "food" : "destination" };
  } catch (err) {
    unstable_rethrow(err);
    return null;
  }
}

/** Slugs of all published destinations — used to pre-render pages at build. */
export async function fetchDestinationSlugs(): Promise<string[]> {
  return (await fetchPublishedCards()).map((d) => d.slug).filter(Boolean);
}

/** Name search over published destinations. */
export async function searchDestinations(term: string, limit = 20): Promise<DestinationWithRelations[]> {
  const q = term.trim().toLowerCase();
  if (!q) return [];
  const rows = (await fetchPublishedCards()).filter((d) => [d.name, dishName(d.slug)].some(name => name?.toLowerCase().includes(q))).slice(0, limit);
  return withRelations(rows);
}

/** Related destinations within the same district (else category). */
export async function fetchRelatedDestinations(
  destinationId: string,
  kind: ReturnType<typeof guideKind>,
  districtId?: string | null,
  categoryId?: string | null,
  limit = 4,
): Promise<DestinationWithRelations[]> {
  let rows = (await fetchPublishedCards()).filter((d) => d.id !== destinationId);
  if (kind === "place" && districtId) rows = rows.filter((d) => d.district_id === districtId);
  else if (kind === "place" && categoryId) rows = rows.filter((d) => d.category_id === categoryId);
  rows.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  return (await withRelations(rows)).filter(d => guideKind(d) === kind).slice(0, limit);
}

/** Approved gallery photos for a destination. */
export async function fetchDestinationGallery(destinationId: string): Promise<DestinationGalleryItem[]> {
  if (!isFirebaseConfigured) return [];
  try {
    const rows = await publicDb.list<DestinationGalleryItem>("destinationGallery", {
      where: [
        ["destination_id", "==", destinationId],
        ["approved", "==", true],
      ],
    });
    return rows.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  } catch (err) {
    unstable_rethrow(err);
    return [];
  }
}

function countBy(rows: Card[], key: "district_id" | "category_id"): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of rows) {
    const k = r[key];
    if (k) counts[k] = (counts[k] ?? 0) + 1;
  }
  return counts;
}

export async function fetchDestinationCountsByDistrict(): Promise<Record<string, number>> {
  return countBy((await withRelations(await fetchPublishedCards())).filter(d => guideKind(d) !== "food"), "district_id");
}

export async function fetchDestinationCountsByCategory(): Promise<Record<string, number>> {
  return countBy(await fetchPublishedCards(), "category_id");
}

export async function fetchFeaturedDestinations(limit = 8, placesOnly = false): Promise<DestinationWithRelations[]> {
  return fetchDestinations({ featured: true, limit, placesOnly });
}
