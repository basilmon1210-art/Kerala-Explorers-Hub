import test from "node:test";
import assert from "node:assert/strict";
import {
  NEARBY_RADIUS_KM,
  geohashFor,
  geohashRanges,
  isValidCoord,
  selectNearby,
} from "../src/lib/geo/nearby.ts";

// Munnar town centre (approx.)
const MUNNAR = { latitude: 10.0889, longitude: 77.0595 };

// ~1 degree latitude = 111.19 km  → offset helper
const north = (km: number) => ({
  latitude: MUNNAR.latitude + km / 111.19,
  longitude: MUNNAR.longitude,
});

test("keeps only rows within 5 km, nearest first", () => {
  const rows = [
    { id: "far20", ...north(20) },
    { id: "edge4_9", ...north(4.9) },
    { id: "near1", ...north(1) },
    { id: "out5_2", ...north(5.2) },
    { id: "near3", ...north(3) },
  ];
  const res = selectNearby(MUNNAR, rows);
  assert.deepEqual(res.map((r) => r.id), ["near1", "near3", "edge4_9"]);
  assert.ok(res.every((r) => r.distanceKm <= NEARBY_RADIUS_KM));
  assert.ok(Math.abs(res[0].distanceKm - 1) < 0.02);
});

test("de-duplicates rows returned by overlapping geohash ranges", () => {
  const a = { id: "a", ...north(1) };
  const res = selectNearby(MUNNAR, [a, a, { ...a }]);
  assert.equal(res.length, 1);
});

test("drops rows with missing / invalid coordinates", () => {
  const res = selectNearby(MUNNAR, [
    { id: "n", latitude: null, longitude: null },
    { id: "u", latitude: undefined, longitude: 77 },
    { id: "nan", latitude: Number.NaN, longitude: 77 },
    { id: "zero", latitude: 0, longitude: 0 },
    { id: "ok", ...north(0.5) },
  ]);
  assert.deepEqual(res.map((r) => r.id), ["ok"]);
});

test("neighbouring-district business 3 km away qualifies, same-district 20 km does not", () => {
  const res = selectNearby(MUNNAR, [
    { id: "same-district-20km", ...north(20) },
    { id: "other-district-3km", latitude: MUNNAR.latitude - 3 / 111.19, longitude: MUNNAR.longitude },
  ]);
  assert.deepEqual(res.map((r) => r.id), ["other-district-3km"]);
});

test("geohash ranges cover every point inside the radius (no false negatives)", () => {
  const ranges = geohashRanges(MUNNAR, NEARBY_RADIUS_KM);
  assert.ok(ranges.length >= 1 && ranges.length <= 9);
  // Sample a ring of points at 4.9 km in 36 directions.
  for (let deg = 0; deg < 360; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    const lat = MUNNAR.latitude + (4.9 * Math.cos(rad)) / 111.19;
    const lng =
      MUNNAR.longitude + (4.9 * Math.sin(rad)) / (111.19 * Math.cos((MUNNAR.latitude * Math.PI) / 180));
    const hash = geohashFor(lat, lng);
    assert.ok(
      ranges.some(([s, e]) => hash >= s && hash <= e),
      `point at ${deg}° not covered by any geohash range`,
    );
  }
});

test("isValidCoord", () => {
  assert.equal(isValidCoord(10, 76), true);
  assert.equal(isValidCoord(91, 76), false);
  assert.equal(isValidCoord("10", 76), false);
  assert.equal(isValidCoord(0, 0), false);
});

import { mergeRanges } from "../src/lib/geo/nearby.ts";

test("mergeRanges collapses overlapping/touching ranges and never loses coverage", () => {
  assert.deepEqual(mergeRanges([["b", "d"], ["a", "b"], ["c", "e"], ["x", "z"]]), [["a", "e"], ["x", "z"]]);
  assert.deepEqual(mergeRanges([["a", "b"]]), [["a", "b"]]);
  // coverage is preserved for real bounds
  const raw = geohashRanges(MUNNAR, NEARBY_RADIUS_KM);
  for (let deg = 0; deg < 360; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    const h = geohashFor(MUNNAR.latitude + (4.9 * Math.cos(rad)) / 111.19, MUNNAR.longitude + (4.9 * Math.sin(rad)) / (111.19 * Math.cos((MUNNAR.latitude * Math.PI) / 180)));
    assert.ok(raw.some(([s, e]) => h >= s && h <= e), `deg ${deg}`);
  }
});
