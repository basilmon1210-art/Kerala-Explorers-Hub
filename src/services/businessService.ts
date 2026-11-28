import { unstable_cache } from "next/cache";
import { publicDb, collectionTag } from "@/lib/firebase/firestore";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import {
  NEARBY_RADIUS_KM,
  geohashRanges,
  isValidCoord,
  selectNearby,
  type LatLng,
} from "@/lib/geo/nearby";
import type { Hotel, NearbyListing, Restaurant } from "@/types/entities";

/**
 * businessService — hotels & restaurants near a destination.
 *
 * Reads are minimised at every level:
 *  1. Geohash range queries (merged so neighbouring cells are ONE query) fetch a small
 *     superset. Only `approved` listings are queried (and publicly readable by Security Rules).
 *  2. Each query is PROJECTED to the card fields — no descriptions, emails or geohash.
 *  3. selectNearby() de-duplicates, drops rows without valid coordinates, applies the TRUE
 *     great-circle 5 km cut-off and sorts nearest-first.
 *  4. The whole sorted result for a destination is cached once (`unstable_cache`, tagged
 *     fs:hotels / fs:restaurants). Page 2, page 3, repeat visits and other visitors of the
 *     same destination therefore cost ZERO Firestore reads until the tag is revalidated
 *     (admin edit / Cloud Function) or the 5-minute TTL passes.
 * District is never consulted: only coordinates decide eligibility.
 */

export type BusinessKind = "hotels" | "restaurants";

/** Safety cap per merged range query (a 5 km circle holds far fewer listings). */
const RANGE_QUERY_CAP = 300;
const CACHE_SECONDS = 300;

const COMMON = [
  "name", "slug", "image", "images", "rating", "review_count", "address", "latitude", "longitude",
  "facilities", "verified", "phone", "website",
];
const FIELDS: Record<BusinessKind, string[]> = {
  hotels: [...COMMON, "property_type", "price_per_night"],
  restaurants: [...COMMON, "restaurant_type", "cuisines", "price_range", "opening_hours"],
};

export interface NearbyPage<T> {
  status: "ok" | "no-coordinates";
  items: NearbyListing<T>[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

type Row = { id: string; latitude?: number | null; longitude?: number | null };

/** Uncached: runs the range queries and returns EVERY listing within the radius, nearest first. */
async function queryNearby(kind: BusinessKind, lat: number, lng: number, radiusKm: number) {
  const center: LatLng = { latitude: lat, longitude: lng };
  const batches = await Promise.all(
    geohashRanges(center, radiusKm).map(([start, end]) =>
      publicDb.list<Row>(kind, {
        where: [
          ["approval_status", "==", "approved"],
          ["geohash", ">=", start],
          ["geohash", "<=", end],
        ],
        orderBy: [["geohash"]],
        limit: RANGE_QUERY_CAP,
        select: FIELDS[kind],
      }),
    ),
  );
  return selectNearby(center, batches.flat(), radiusKm);
}

/** Cached per (kind, rounded centre, radius). Invalidated by `revalidateTag("fs:<kind>")`. */
const cachedNearby = (kind: BusinessKind, lat: number, lng: number, radiusKm: number) =>
  unstable_cache(
    () => queryNearby(kind, lat, lng, radiusKm),
    ["nearby-v2", kind, lat.toFixed(5), lng.toFixed(5), String(radiusKm)],
    { revalidate: CACHE_SECONDS, tags: [collectionTag(kind)] },
  )();

export async function fetchNearbyBusinesses<K extends BusinessKind>(
  kind: K,
  center: Partial<LatLng> | null,
  opts: { page?: number; pageSize?: number; radiusKm?: number } = {},
): Promise<NearbyPage<K extends "hotels" ? Hotel : Restaurant>> {
  type T = K extends "hotels" ? Hotel : Restaurant;
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(30, Math.max(1, opts.pageSize ?? 10));
  const empty = (status: "ok" | "no-coordinates"): NearbyPage<T> => ({
    status, items: [], total: 0, page, pageSize, hasMore: false,
  });

  if (!center || !isValidCoord(center.latitude, center.longitude)) return empty("no-coordinates");
  if (!isFirebaseConfigured) return empty("ok");

  const all = (await cachedNearby(kind, center.latitude as number, center.longitude as number, opts.radiusKm ?? NEARBY_RADIUS_KM)) as unknown as NearbyListing<T>[];
  const from = (page - 1) * pageSize;
  return {
    status: "ok",
    items: all.slice(from, from + pageSize),
    total: all.length,
    page,
    pageSize,
    hasMore: from + pageSize < all.length,
  };
}
