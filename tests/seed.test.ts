import test from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../scripts/seed-rows.mjs";

const docs = buildSeed();
const by = (c: string) => docs.filter((d: any) => d.collection === c);

test("seed counts match the source SQL", () => {
  assert.equal(by("districts").length, 14);
  assert.equal(by("categories").length, 10);
  assert.equal(by("subcategories").length, 50);
  assert.equal(by("destinations").length, 107);
});

test("ids are unique per collection and relationships resolve", () => {
  for (const c of ["districts", "categories", "subcategories", "destinations"]) {
    const ids = by(c).map((d: any) => d.id);
    assert.equal(new Set(ids).size, ids.length, `${c} ids unique`);
  }
  const ids = (c: string) => new Set(by(c).map((d: any) => d.id));
  for (const d of by("destinations") as any[]) {
    assert.ok(ids("districts").has(d.data.district_id), d.id);
    assert.ok(ids("categories").has(d.data.category_id), d.id);
    if (d.data.subcategory_id) assert.ok(ids("subcategories").has(d.data.subcategory_id), d.id);
  }
});

test("every destination has valid Kerala-area coordinates (needed for 5 km search)", () => {
  for (const d of by("destinations") as any[]) {
    const { latitude: lat, longitude: lng } = d.data;
    assert.ok(lat > 8 && lat < 13 && lng > 74 && lng < 78, `${d.id}: ${lat},${lng}`);
  }
});

test("seeded records are explicit content types", () => {
  assert.ok((by("destinations") as any[]).every((d) => d.data.content_type === "destination"));
});
