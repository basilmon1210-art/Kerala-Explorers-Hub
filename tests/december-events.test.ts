import { createMockFirestore } from "./support/mock-firestore.mjs";
import { runDiscovery } from "../src/lib/discovery/run.ts";
import { programmePending } from "../src/lib/firebase/firestore.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { carnivalSource, hosts } from "../src/lib/discovery/calendar.ts";
import { calendarAsset, readCarnival } from "../src/lib/discovery/carnival.ts";
import { discover } from "../src/lib/discovery/sources.ts";
import { plan, settings } from "../src/lib/discovery/plan.ts";
import { withFirstProgramme } from "../src/lib/discovery/highlights.ts";
import { compareHomeEvents, dateLabel, eventPhase, timeLabel } from "../src/lib/events.ts";
import { eventPhoto, googleImages } from "../src/lib/event-photo.ts";
import photos from "../src/lib/event-photos.json" with { type: "json" };
import { sniffImage } from "../src/lib/drive/image.ts";

const now = new Date("2026-12-22T20:00:00+05:30");
const until = "2027-03-22";
const districts = [{ id: "d", name: "Ernakulam" }];
const names = new Map([["d", districts[0]]]);
const marathon = {
  id: "marathon",
  name: "Cochin Carnival – Toofan Marathon",
  time: "5:30 AM",
  category: "Sports",
  venue: "Vasco da Gama Square, Fort Kochi",
  dateISO: "2026-12-27",
};
const live = { ...marathon, id: "band", name: "Live Band", time: "7:00 PM", category: "Music" };
const html = '<script type="module" src="/assets/index-abc123.js"></script>';
const bundle = (items: unknown[]) =>
  'throw Error("do not execute");className:"opening-dates",children:"12 December 2026 – 1 January 2027";JSON.parse(\'' +
  JSON.stringify(items) +
  "')";

test("Committee calendar follows only its versioned asset and fails closed on missing dates or districts", () => {
  assert.equal(calendarAsset(html), carnivalSource + "assets/index-abc123.js");
  assert.equal(calendarAsset(html.replace("/assets", "https://example.org/assets")), null);
  assert.equal(calendarAsset(html.replace("/assets", "/assets/../assets")), null);
  assert.deepEqual(readCarnival(bundle([marathon]), []), []);
  assert.deepEqual(readCarnival(bundle([marathon]).replace("December", "Junk"), districts), []);
  assert.deepEqual(readCarnival(bundle([{ ...marathon, time: "99:00 AM" }]), districts), []);
  assert.deepEqual(readCarnival(bundle([{ ...marathon, id: "../x" }]), districts), []);
  assert.deepEqual(
    readCarnival(bundle([{ ...marathon, dateISO: "2026-12-32" }]), districts).filter((x) => x.start_date === "2026-12-32"),
    [],
  );
});

test("December discovery selects one daily highlight, filters expired days and reuses a 304 response", async () => {
  assert.ok(settings(null, hosts()).sources.includes(carnivalSource));
  const input = bundle([
    live,
    marathon,
    { ...live, id: "new-year", dateISO: "2027-01-01" },
    { ...live, id: "old", dateISO: "2026-12-16" },
  ]);
  const first = await discover(
    [carnivalSource],
    districts,
    [],
    async (url) => (url === carnivalSource ? new Response(html, { headers: { etag: '"one"' } }) : new Response(input)),
    +now,
    until,
    0,
  );
  assert.deepEqual(first.failed, []);
  assert.equal(first.rows.length, 3);
  const [parent, race, show] = first.rows;
  assert.equal(dateLabel(parent), "12 Dec 2026 – 1 Jan 2027");
  assert.equal(eventPhase(parent, now), "happening_now");
  assert.equal(race.starts_at, "2026-12-27T00:00:00.000Z");
  assert.equal(race.external_url, "https://www.cochincarnivalmarathon.com/");
  assert.equal(timeLabel(show), "7:00 PM");
  assert.equal(plan([], first.rows, [], +now, until, 0, false).stats.published, 3);
  const next = await discover(
    [carnivalSource],
    districts,
    first.cache,
    async (url, headers) => {
      assert.equal(url, carnivalSource);
      assert.equal(headers?.["If-None-Match"], '"one"');
      return new Response(null, { status: 304 });
    },
    +now,
    until,
    0,
  );
  assert.deepEqual(next.rows, first.rows);
  const withdrawn = readCarnival(bundle([{ ...marathon, status: "Cancelled" }]), districts);
  assert.equal(withdrawn[1].cancelled, true);
  assert.equal(withdrawn[1].verified, false);
});

test("First programme honours the source switch, successful sync, duplicate protection and expiry", async () => {
  const rows = await withFirstProgramme([], names, now, async (source) => source === carnivalSource);
  assert.equal(rows.length, 11);
  assert.equal(rows[0].title, "Cochin Carnival");
  assert.equal(rows[0].district_id, "d");
  assert.deepEqual(await withFirstProgramme([], names, now, async () => false), []);
  assert.deepEqual(await withFirstProgramme(rows, names, now, async () => true), rows);
  assert.deepEqual(await withFirstProgramme([], names, new Date(+now + 72 * 3600000), async () => true), []);
  const january = { ...rows.at(-1)!, featured: true };
  const ordered = [january, ...rows.slice(0, -1).reverse()].sort((a, b) => compareHomeEvents(a, b, now));
  assert.equal(ordered.at(-1), january);
  assert.equal(ordered[1].start_date, "2026-12-23");
  assert.equal(ordered[5].title, marathon.name);
  assert.equal(eventPhase(ordered[0], new Date("2027-01-02T00:00:00+05:30")), "completed");
});

test("All December and January highlights select distinct attributable photographs", async () => {
  const entries = await withFirstProgramme([], names, now, async () => true);
  const matches = entries.map((e) => eventPhoto(e.title, e.category, e.location));
  for (const title of [
    "Adoor Gajamela",
    "Arthunkal Perunnal",
    "Athirampuzha Perunnal",
    "Uthralikkavu Pooram",
    "Arattupuzha Pooram",
  ])
    matches.push(eventPhoto(title, "Public event"));
  assert.equal(matches.length, 16);
  assert.equal(new Set(matches.map((p) => p?.src)).size, 16);
  for (const item of matches) {
    assert.ok(item);
    assert.match(item.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  }
  assert.equal(matches[5]?.caption, "Kochi Navy Marathon, 2017");
  assert.equal(matches[6]?.author, "Akshaysekhar");
  assert.equal(matches[8]?.src, "/event-photos/sithara.jpg");
});

test("Each bundled photo is a JPEG with a source, license, author and caption", () => {
  for (const [key, photo] of Object.entries(photos)) {
    const bytes = readFileSync(new URL("../public/event-photos/" + key + ".jpg", import.meta.url));
    assert.equal(sniffImage(bytes), "image/jpeg");
    assert.ok(bytes.length < 500000);
    assert.ok(photo.author && photo.caption && photo.title && photo.license);
    assert.equal(new URL(photo.source).hostname, "commons.wikimedia.org");
    assert.ok(["creativecommons.org", "data.gov.in"].includes(new URL(photo.licenseUrl).hostname));
    assert.equal(new URL(photo.licenseUrl).protocol, "https:");
  }
});

test("Future events use reviewed subjects and venues or keep the date without guessing", () => {
  assert.match(eventPhoto("Nehru Trophy Boat Race 2027", null)!.src, /boat-race\.jpg$/);
  assert.match(eventPhoto("Theyyam performance", "Festival")!.src, /theyyam\.jpg$/);
  assert.match(eventPhoto("Annual meeting", null, "Vasco da Gama Square, Fort Kochi")!.src, /fort-kochi\.jpg$/);
  assert.equal(eventPhoto("Open chess tournament", "Sports", "Kannur"), null);
  const link = new URL(googleImages("Music & Dance #1", "Main Hall, Kochi"));
  assert.equal(link.origin, "https://www.google.com");
  assert.equal(link.searchParams.get("udm"), "2");
  assert.equal(link.searchParams.get("q"), "Music & Dance #1 Main Hall, Kochi Kerala");
});

test("Scheduled committee sync replaces the first programme without duplicating records", async (t) => {
  const db = createMockFirestore();
  await db.listen(0);
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:" + db.server.address().port;
  process.env.FIREBASE_PROJECT_ID = "test";
  t.after(async () => {
    await db.close();
    delete process.env.FIRESTORE_EMULATOR_HOST;
    delete process.env.FIREBASE_PROJECT_ID;
  });
  db.put("districts", "d", { name: "Ernakulam" });
  db.put("eventAutomation", "settings", { sources: [carnivalSource] });
  const http = async (url) =>
    url.endsWith("/robots.txt")
      ? new Response("User-agent: *\nAllow: /")
      : new Response(url === carnivalSource ? html : bundle([marathon]));
  assert.equal(await programmePending(carnivalSource), true);
  const opts = { now: +now, env: {}, http, scheduled: true };
  assert.equal((await runDiscovery(opts)).stats.published, 2);
  assert.equal(db.get("eventAutomation", "run").committeeSyncedAt, now.toISOString());
  assert.equal(await programmePending(carnivalSource), false);
  assert.equal((await runDiscovery(opts)).state, "skipped");
  assert.equal(db.all("events").length, 2);
});
