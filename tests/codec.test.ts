import test from "node:test";
import assert from "node:assert/strict";
import {
  buildStructuredQuery,
  decodeDocument,
  decodeValue,
  encodeValue,
  fieldPath,
  updateMask,
} from "../src/lib/firebase/codec.ts";

test("encode/decode round-trip for supported types", () => {
  const input = {
    s: "kerala",
    i: 7,
    f: 10.5,
    b: true,
    n: null,
    arr: ["a", 1, { x: 2 }],
    obj: { lat: 10.08, tags: [] as string[] },
  };
  const enc = encodeValue(input);
  assert.deepEqual(decodeValue(enc), input);
});

test("integers use integerValue, floats doubleValue, undefined is dropped from maps", () => {
  assert.deepEqual(encodeValue(3), { integerValue: "3" });
  assert.deepEqual(encodeValue(3.2), { doubleValue: 3.2 });
  const m = encodeValue({ a: 1, b: undefined }) as { mapValue: { fields: object } };
  assert.deepEqual(Object.keys(m.mapValue.fields), ["a"]);
});

test("decodeDocument extracts id from resource name", () => {
  const d = decodeDocument<{ name: string }>({
    name: "projects/p/databases/(default)/documents/destinations/abc123",
    fields: { name: { stringValue: "Munnar" } },
  });
  assert.deepEqual(d, { name: "Munnar", id: "abc123" });
});

test("structured query: where / order / limit / cursor", () => {
  const q = buildStructuredQuery("hotels", {
    where: [
      ["status", "==", "published"],
      ["geohash", ">=", "tdq"],
      ["geohash", "<=", "tdq~"],
    ],
    orderBy: [["geohash"]],
    limit: 50,
    startAfter: ["tdqa"],
  }) as Record<string, any>;
  assert.equal(q.from[0].collectionId, "hotels");
  assert.equal(q.where.compositeFilter.op, "AND");
  assert.equal(q.where.compositeFilter.filters.length, 3);
  assert.equal(q.where.compositeFilter.filters[1].fieldFilter.op, "GREATER_THAN_OR_EQUAL");
  assert.equal(q.orderBy[0].direction, "ASCENDING");
  assert.equal(q.limit, 50);
  assert.deepEqual(q.startAt, { values: [{ stringValue: "tdqa" }], before: false });
});

test("single filter is not wrapped in compositeFilter", () => {
  const q = buildStructuredQuery("districts", { where: [["slug", "==", "idukki"]] }) as Record<string, any>;
  assert.equal(q.where.fieldFilter.field.fieldPath, "slug");
  assert.equal(q.where.compositeFilter, undefined);
});

test("field paths and update masks quote unsafe names", () => {
  assert.equal(fieldPath("display_order"), "display_order");
  assert.equal(fieldPath("a-b"), "`a-b`");
  assert.deepEqual(updateMask({ a: 1, "b-c": 2, skip: undefined }), ["a", "`b-c`"]);
});

test("select projection", () => {
  const q = buildStructuredQuery("destinations", { select: ["name", "slug"] }) as Record<string, any>;
  assert.deepEqual(q.select, { fields: [{ fieldPath: "name" }, { fieldPath: "slug" }] });
});
