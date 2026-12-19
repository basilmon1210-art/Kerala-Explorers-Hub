import test from "node:test";
import assert from "node:assert/strict";
import { createMockFirestore } from "./support/mock-firestore.mjs";
import { extract, hosts, normalize, https, trusted, dayMs } from "../src/lib/discovery/calendar.ts";
import { acquire, newKey, mediaRoot, imagePath } from "../src/lib/discovery/media.ts";
import { plan } from "../src/lib/discovery/plan.ts";
import { runDiscovery } from "../src/lib/discovery/run.ts";
import { bounded, downloader, discover } from "../src/lib/discovery/sources.ts";
import { eventPhase } from "../src/lib/events.ts";
import { adminDb } from "../src/lib/firebase/firestore.ts";

const origin = "https://www.keralatourism.org",
  url = origin + "/calendar/";
const districts = [{ id: "d", name: "Ernakulam" }],
  now = Date.parse("2027-01-10T06:00:00+05:30");
const data = {
  "@type": "MusicEvent",
  identifier: "123",
  name: "Test Concert 2027",
  startDate: "2027-01-09",
  endDate: "2027-01-11",
  location: { name: "Hall", address: { addressLocality: "Kochi", addressRegion: "Kerala" } },
};
const event = (changes = {}) => normalize({ ...data, ...changes }, url, districts)!;
const planned = (rows, candidates, blocks = [], day = now, quota = 0) =>
  plan(
    rows.map((row) => ({ row, version: "v" })),
    candidates,
    blocks,
    day,
    "2027-04-10",
    quota,
    true,
  );
const poster = {
  url: origin + "/poster.png",
  creditText: "Test Author",
  license: "https://creativecommons.org/licenses/by/4.0/",
};
const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
const webp = Uint8Array.from([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]);

test("IST duration and midnight expiry, offsets, invalid dates, missing location and foreign listings", () => {
  const e = event();
  assert.equal(e.district_id, "d");
  assert.equal(eventPhase(e, new Date("2027-01-11T23:59:59.999+05:30")), "happening_now");
  assert.equal(eventPhase(e, new Date("2027-01-12T00:00:00+05:30")), "completed");
  const timed = event({ startDate: "2027-01-09T22:05:00Z", endDate: "2027-01-10T18:30:00Z" });
  assert.equal(timed.start_date, "2027-01-10");
  assert.equal(timed.start_time, "03:35:00");
  assert.equal(timed.end_time, "00:00:00");
  assert.equal(event({ startDate: "2027-02-30" }), null);
  assert.equal(event({ location: { address: { addressRegion: "Goa" } } }), null);
  assert.equal(planned([], [event({ location: "Uncertain" })]).rows[0].status, "draft");
  assert.equal(planned([], [event({ startDate: "2027-05-01", endDate: null })]).rows.length, 0);
});
test("calendar cards resolve to official JSON-LD using data literals only, cache validators and RSS explicit dates", async () => {
  const link = { parent: "/event", slug: "/test-concert/12/" };
  const card = { heading: data.name, fromDate: data.startDate, toDate: data.endDate, link };
  const payload = JSON.stringify([1, "a:" + JSON.stringify({ items: [card] }) + "\n"]);
  const markup = "<script>self.__next_f.push(" + payload + ")</script><script>throw Error('never run')</script>";
  const detail =
    '<script type="application/ld+json">' +
    JSON.stringify({ "@graph": [{ ...data, url: origin + link.parent + link.slug }] }) +
    "</script>";
  const r = await discover(
    [url],
    districts,
    [],
    async (u) => new Response(u === url ? markup : detail, { headers: { etag: "v1" } }),
    now,
    "2027-04-10",
    0,
  );
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].verified, true);
  const cached = await discover(
    [url],
    districts,
    r.cache,
    async (_, headers) => {
      assert.equal(headers["If-None-Match"], "v1");
      return new Response(null, { status: 304 });
    },
    now,
    "2027-04-10",
    0,
  );
  assert.deepEqual(cached.rows, r.rows);
  const rss =
    "<rss><channel><item><title>Concert</title><ev:startdate>2027-01-20</ev:startdate><ev:location>Kochi</ev:location></item><item><title>News</title><pubDate>2027-01-21</pubDate></item></channel></rss>";
  assert.equal(extract(rss, url, districts).length, 1);
});
test("idempotent merge, multi-source duplicates, reschedule, cancellation, overrides and blocks", () => {
  const e = event(),
    other = { ...e, source_url: "https://other.example/calendar", source_event_id: "xyz" };
  const one = planned([], [e, other]);
  assert.equal(one.created, 1);
  assert.equal(one.stats.published, 1);
  assert.equal(planned(one.rows, [e]).ops.length, 0);
  const moved = event({ startDate: "2027-01-15", endDate: null, eventStatus: "https://schema.org/EventRescheduled" });
  const movedPlan = planned(one.rows, [moved], [], now + 3 * dayMs);
  assert.equal(movedPlan.rows[0].start_date, "2027-01-15");
  assert.equal(movedPlan.ops[0].version, "v");
  assert.equal(movedPlan.rows[0].id, one.rows[0].id);
  const cancelled = event({ eventStatus: "https://schema.org/EventCancelled" });
  assert.equal(planned(one.rows, [cancelled]).rows[0].status, "archived");
  assert.equal(planned([{ ...one.rows[0], management: "manual" }], [cancelled]).ops.length, 0);
  assert.equal(planned([], [e], [one.rows[0]]).rows.length, 0);
  assert.equal(planned([], [e, { ...other, start_date: "2027-01-10" }]).rows[0].verification, "review");
  assert.equal(planned(one.rows, []).ops.length, 0);
});
test("bounded active and daily quotas include previews and manual reruns", () => {
  const many = Array.from({ length: 30 }, (_, i) => event({ identifier: "e" + i, name: "Venue " + i }));
  assert.equal(planned([], many).created, 20);
  assert.equal(planned([], many, [], now, 19).created, 1);
  const rows = Array.from({ length: 100 }, (_, i) => ({ ...event(), id: "manual-" + i, status: "published" }));
  assert.equal(planned(rows, many).created, 0);
});
test("unapproved hosts, aliases, robots, malicious redirects and oversized responses are rejected", async () => {
  for (const bad of [
    "http://www.keralatourism.org",
    "https://127.0.0.1",
    "https://[::1]",
    "https://www.keralatourism.org@localhost/",
    "https://www.keralatourism.org.evil.com/",
    "https://www.keralatourism.org:8888/",
  ])
    assert.equal(trusted(bad, hosts()), false);
  assert.equal(https("javascript:alert(1)"), null);
  let hits = 0;
  const download = downloader(hosts(), async (u, opts) => {
    hits++;
    assert.equal(opts.redirect, "manual");
    if (u.endsWith("robots.txt")) return new Response("User-agent: *\nDisallow: /private");
    return Response.redirect("https://127.0.0.1", 302);
  });
  await assert.rejects(download(origin + "/private/image.jpg"));
  assert.equal(hits, 1);
  await assert.rejects(download(url));
  assert.equal(hits, 2);
  await assert.rejects(bounded(new Response("abcdef"), 3), /size/);
});
function storage() {
  const objects = new Map(),
    deleted = [];
  const env = {
    EVENT_IMAGES: {
      head: async (k) => objects.get(k),
      put: async (k, v) => objects.set(k, v),
      delete: async (k) => {
        deleted.push(k);
        objects.delete(k);
      },
    },
    IMAGES: {
      info: async () => ({ width: 800, height: 500, format: "image/png" }),
      input: () => ({
        transform(options) {
          assert.equal(options.fit, "pad");
          return { output: async () => ({ response: () => new Response(webp) }) };
        },
      }),
    },
  };
  return { env, objects, deleted };
}
test("only explicitly licensed images, validated bytes and dimensions, existing uploads reused", async () => {
  assert.equal(event({ image: poster.url }).poster, null);
  assert.equal(event({ image: { ...poster, license: "https://invalid.example/" } }).poster, null);
  const image = event({ image: poster }).poster!;
  const { env, objects } = storage(),
    key = newKey("auto-" + "a".repeat(32));
  const response =
    (bytes = png, type = "image/png") =>
    async () =>
      new Response(bytes, { headers: { "content-type": type } });
  await assert.rejects(acquire(key, image, env, response(png, "image/svg+xml")), /mime/);
  await assert.rejects(acquire(key, image, env, response(webp)), /signature/);
  await assert.rejects(
    acquire(
      key,
      image,
      { ...env, IMAGES: { info: async () => ({ format: "png", width: 9000, height: 9000 }) } },
      response(),
    ),
    /dimensions/,
  );
  await acquire(key, image, env, response());
  await acquire(key, image, env, async () => assert.fail("download repeated"));
  assert.deepEqual(objects.get(mediaRoot + key), webp);
});

async function mock(t) {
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
  db.put("eventAutomation", "settings", { sources: [url], searches: 1 });
  return db;
}
const http = async (u) =>
  u.endsWith("/robots.txt")
    ? new Response("User-agent: *\nAllow: /")
    : u === url
      ? Response.json({ ...data, image: poster })
      : new Response(png, { headers: { "content-type": "image/png" } });
test("dry-run leaves no state. Partial storage failure, shared images and quota failures resume safely", async (t) => {
  const db = await mock(t),
    { env, objects, deleted } = storage();
  const opts = { env, http, now };
  assert.equal((await runDiscovery({ ...opts, dry: true })).stats.published, 1);
  assert.equal(db.all("events").length, 0);
  assert.equal(db.all("eventAutomation").length, 1);
  assert.equal(objects.size, 0);
  const result = await runDiscovery({ ...opts, scheduled: true });
  assert.equal(result.stats.images, 1);
  assert.equal(objects.size, 1);
  assert.equal((await runDiscovery({ ...opts, scheduled: true })).state, "skipped");
  const original = db.all("events")[0],
    key = original.image_key;
  assert.ok(original.cover_image === imagePath + key);
  assert.equal((await runDiscovery(opts)).stats.updated, 0);
  let searches = 0;
  const outage = async (u) => {
    if (String(u).startsWith("https://api.search.brave.com")) searches++;
    return new Response("offline", { status: 429 });
  };
  const failure = { http: outage, now, env: { ...env, BRAVE_SEARCH_KEY: "fixture" } };
  await runDiscovery(failure);
  await runDiscovery(failure);
  assert.equal(searches, 1);
  assert.equal(db.get("events", original.id).status, "published");
  db.put("events", "manual", { ...data, cover_image: original.cover_image, status: "published", start_date: "2027-01-01" });
  const expired = { ...failure, now: now + 3 * dayMs };
  await runDiscovery(expired);
  assert.equal(deleted.length, 0);
  assert.equal(db.get("events", original.id).cleanup, "pending");
  db.put("events", "manual", {
    status: "published",
    start_date: "2027-01-01",
    cover_image: "https://manual.example/image.jpg",
  });
  const del = env.EVENT_IMAGES.delete;
  env.EVENT_IMAGES.delete = async () => {
    throw Error("R2 offline");
  };
  await runDiscovery(expired);
  assert.equal(db.all("eventMedia").length, 1);
  assert.ok(db.get("events", original.id));
  env.EVENT_IMAGES.delete = del;
  assert.equal((await runDiscovery(expired)).stats.deleted, 1);
  assert.deepEqual(deleted, [mediaRoot + key]);
  assert.equal(db.all("eventMedia").length, 0);
  assert.equal(db.all("events")[0].id, "manual");
});
test("an overlapping run cannot take a lease and a permission failure never starts acquisition", async (t) => {
  const db = await mock(t);
  let signal, release;
  const ready = new Promise((resolve) => (signal = resolve)),
    pause = new Promise((resolve) => (release = resolve));
  const inFlight = runDiscovery({
    now,
    http: async (u) => {
      signal();
      await pause;
      return http(u);
    },
  });
  await ready;
  assert.equal((await runDiscovery({ now, http })).state, "skipped");
  release();
  await inFlight;
  assert.equal(db.all("events").length, 1);
  t.mock.method(adminDb, "listVersioned", async () => {
    throw Error("permission denied");
  });
  await assert.rejects(runDiscovery({ now, http: async () => assert.fail("network") }), /permission denied/);
  assert.equal(db.get("eventAutomation", "run").lease, 0);
});
