import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { destinationPhoto, destinationPhotos } from "../src/lib/destination-photo.ts";

test("each published catalogue destination has a distinct, credited, versioned local photo", () => {
  const rows = JSON.parse(readFileSync("scripts/catalogue.json", "utf8"));
  const digests = new Set<string>();
  const sources = new Set<string>();
  const paths = new Set<string>();
  for (const { collection, data } of rows) {
    if (collection !== "destinations" || data.status !== "published") continue;
    assert.equal(destinationPhoto(data.slug)?.name, data.name, data.slug);
  }
  for (const [slug, photo] of Object.entries(destinationPhotos)) {
    assert.match(slug, /^[a-z0-9-]+$/);
    assert.match(photo.src, /^\/destination-photos\/[a-z0-9-]+\.[a-f0-9]{12}\.webp$/);
    const data = readFileSync("public" + photo.src);
    assert.equal(data.subarray(0, 4).toString(), "RIFF");
    assert.equal(data.subarray(8, 12).toString(), "WEBP");
    const hash = createHash("sha256").update(data).digest("hex");
    assert.equal(photo.src, "/destination-photos/" + slug + "." + hash.slice(0, 12) + ".webp");
    assert.ok(!digests.has(hash) && !sources.has(photo.source), slug);
    digests.add(hash);
    sources.add(photo.source);
    paths.add(photo.src);
    assert.ok(photo.caption && photo.author && photo.title && photo.license);
    assert.match(photo.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    assert.match(photo.licenseUrl, /^https:\/\/creativecommons\.org\/(licenses\/by(-sa)?|publicdomain\/(zero|mark))\//);
  }
  assert.deepEqual(paths, new Set(readdirSync("public/destination-photos").map(f => "/destination-photos/" + f)));
});

test("admin media takes precedence and unknown slugs never resolve to an unrelated library photo", () => {
  const slug = "alleppey-houseboat-cruise";
  assert.equal(destinationPhoto(slug, "https://example.org/upload.jpg"), null);
  assert.equal(destinationPhoto(slug, null), destinationPhotos[slug]);
  assert.ok(destinationPhoto(slug, "")?.src);
  for (const unknown of ["new-destination", "constructor", "__proto__"]) {
    assert.equal(destinationPhoto(unknown), null);
  }
});
