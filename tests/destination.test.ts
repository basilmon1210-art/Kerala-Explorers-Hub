import test from "node:test";
import assert from "node:assert/strict";
import { directionsUrl, resolveEntryFee } from "../src/lib/destinations/entryFee.ts";

const base = { entry_fee: null, entry_fee_type: null, entry_fee_amount: null };

test("explicit free -> FREE", () => {
  assert.deepEqual(resolveEntryFee({ ...base, entry_fee_type: "free" }), { kind: "free", label: "FREE" });
});
test("paid with amount -> actual amount", () => {
  assert.equal(resolveEntryFee({ ...base, entry_fee_type: "paid", entry_fee_amount: "₹50" }).label, "₹50");
});
test("paid without an amount is NOT invented", () => {
  assert.equal(resolveEntryFee({ ...base, entry_fee_type: "paid" }).label, "Not confirmed");
});
test("unconfirmed / empty -> Not confirmed", () => {
  assert.equal(resolveEntryFee({ ...base, entry_fee_type: "unconfirmed" }).label, "Not confirmed");
  assert.equal(resolveEntryFee(base).label, "Not confirmed");
});
test("legacy free-text fee", () => {
  assert.equal(resolveEntryFee({ ...base, entry_fee: "Free" }).label, "FREE");
  assert.equal(resolveEntryFee({ ...base, entry_fee: "₹30 adults" }).label, "₹30 adults");
});
test("directions prefer coordinates", () => {
  const url = directionsUrl({ latitude: 10.08, longitude: 77.05, google_maps: "https://x", name: "Munnar" });
  assert.ok(url.includes("destination=10.08,77.05"));
  assert.equal(directionsUrl({ latitude: null, longitude: null, google_maps: "https://x", name: "M" }), "https://x");
});
