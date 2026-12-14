import test from "node:test";
import assert from "node:assert/strict";
import { countBy, matchesQuery, sortFolders } from "../src/lib/admin/folders.ts";

test("folder helpers: counts, search, sort", () => {
  const rows = [{ c: "a" }, { c: "a" }, { c: "b" }, { c: null }];
  assert.deepEqual([...countBy(rows, (r) => r.c)], [["a", 2], ["b", 1]]);
  assert.equal(matchesQuery("TEA", "Munnar tea gardens"), true);
  assert.equal(matchesQuery("zzz", "Munnar", null), false);
  assert.equal(matchesQuery("", "anything"), true);
  const list = [{ name: "B", display_order: 2 }, { name: "A", display_order: 3 }, { name: "C", display_order: 1 }];
  assert.deepEqual(sortFolders(list, "order", () => 0).map((x) => x.name), ["C", "B", "A"]);
  assert.deepEqual(sortFolders(list, "name", () => 0).map((x) => x.name), ["A", "B", "C"]);
  assert.deepEqual(sortFolders(list, "size", (r) => ({ A: 1, B: 5, C: 3 })[r.name]!).map((x) => x.name), ["B", "C", "A"]);
  assert.deepEqual(sortFolders(list, "bogus", () => 0).map((x) => x.name), ["C", "B", "A"]);
});

