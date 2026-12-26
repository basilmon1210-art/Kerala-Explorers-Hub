import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dishName, guideKind } from "../src/lib/destinations/guide.ts";
import { recipes } from "../src/lib/destinations/recipes.ts";

test("legacy culinary and arts entries get their own guides without changing stored content types", () => {
  const rows = JSON.parse(readFileSync("scripts/catalogue.json", "utf8"));
  const food = rows.filter(r => r.collection === "destinations" && r.data.category_id === "culinary");
  assert.equal(food.length, 4);
  for (const { data } of food) {
    assert.equal(guideKind(data), "food");
    assert.ok(dishName(data.slug));
    const recipe = recipes[data.slug];
    assert.ok(recipe.ingredients.length >= 6 && recipe.steps.length >= 5);
    assert.ok(recipe.time && recipe.yield && recipe.serving);
  }
  for (const { data } of rows.filter(r => r.collection === "destinations" && r.data.category_id === "arts-culture")) {
    assert.equal(guideKind({ ...data, category: { slug: "arts-culture" } }), "culture");
  }
  assert.equal(guideKind({slug:"theyyam-parassinikadavu"}), "culture");
  assert.equal(guideKind({slug:"new-dish",content_type:"food"}), "food");
  assert.equal(guideKind({slug:"new-dish",category:{slug:"culinary"}}), "food");
  assert.equal(guideKind({slug:"varkala-beach"}), "place");
});
