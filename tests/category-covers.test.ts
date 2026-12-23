import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { categoryCovers } from "../src/lib/category-covers.ts";
import { destinationPhoto } from "../src/lib/destination-photo.ts";

test("each category reuses a photo from its own published destinations", () => {
  const catalogue = JSON.parse(readFileSync("scripts/catalogue.json", "utf8"));
  const cards = catalogue.filter(r => r.collection === "destinations" && r.data.status === "published").map(r => r.data);
  const covers = categoryCovers(cards);
  for (const { id } of catalogue.filter(r => r.collection === "categories")) {
    const cover = covers.get(id);
    assert.ok(cover);
    assert.ok(cards.some(d => d.category_id === id && destinationPhoto(d.slug)?.src === cover.image));
  }
});

test("a moved destination follows its current category and missing photos are skipped", () => {
  const item = { slug: "varkala-beach", name: "Varkala", category_id: "new", thumbnail: "/photo.jpg" };
  const covers = categoryCovers([
    { ...item, slug: "unknown", category_id: "empty", thumbnail: null },
    { ...item, slug: "cherai-beach", thumbnail: null },
    item,
  ]);
  assert.equal(covers.size, 1);
  assert.equal(covers.get("new")?.image, item.thumbnail);
  assert.equal(categoryCovers([{ ...item, slug: "cherai-beach", thumbnail: null }]).get("new")?.image,
    destinationPhoto("cherai-beach")?.src);
});
