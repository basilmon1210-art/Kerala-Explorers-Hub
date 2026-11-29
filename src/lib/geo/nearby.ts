import { distanceBetween, geohashForLocation, geohashQueryBounds } from "geofire-common";

/** Hotels and restaurants are listed only within this radius of a destination. */
export const NEARBY_RADIUS_KM = 5;

export type LatLng = { latitude: number; longitude: number };

export function isValidCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    // (0,0) is the classic "unset" value and is in the Gulf of Guinea, not Kerala.
    !(lat === 0 && lng === 0)
  );
}

/** Geohash stored on every hotel/restaurant so Firestore can range-query it. */
export function geohashFor(lat: number, lng: number): string {
  return geohashForLocation([lat, lng], 9);
}

/** [start, end] geohash ranges that together cover the circle around `center`. */
export function geohashRanges(center: LatLng, radiusKm: number): Array<[string, string]> {
  return mergeRanges(geohashQueryBounds([center.latitude, center.longitude], radiusKm * 1000));
}

/**
 * geohashQueryBounds can return overlapping or touching ranges (neighbouring cells). Merging
 * them means fewer Firestore queries for the same area; the exact-distance filter makes the
 * result identical.
 */
export function mergeRanges(ranges: Array<[string, string]>): Array<[string, string]> {
  const sorted = [...ranges].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const out: Array<[string, string]> = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) {
      if (e > last[1]) last[1] = e;
    } else out.push([s, e]);
  }
  return out;
}

export type WithCoords = { id: string; latitude?: number | null; longitude?: number | null };

/**
 * Turns the (superset) rows returned by the geohash range queries into the
 * exact answer: de-duplicates overlapping ranges, drops rows with missing or
 * invalid coordinates, keeps only rows within `radiusKm` by true great-circle
 * distance, and sorts nearest first.
 */
export function selectNearby<T extends WithCoords>(
  center: LatLng,
  rows: T[],
  radiusKm: number = NEARBY_RADIUS_KM,
): Array<T & { distanceKm: number }> {
  const seen = new Set<string>();
  const out: Array<T & { distanceKm: number }> = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    if (!isValidCoord(row.latitude, row.longitude)) continue;
    const distanceKm = distanceBetween(
      [center.latitude, center.longitude],
      [row.latitude as number, row.longitude as number],
    );
    if (distanceKm <= radiusKm) out.push({ ...row, distanceKm });
  }
  return out.sort((a, b) => a.distanceKm - b.distanceKm || a.id.localeCompare(b.id));
}

export function formatDistance(km: number): string {
  return km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : `${km.toFixed(1)} km`;
}
