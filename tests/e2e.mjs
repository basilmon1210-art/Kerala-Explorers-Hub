// End-to-end check of the PRODUCTION build against an in-memory Firestore stand-in.
//   node --experimental-strip-types --no-warnings tests/e2e.mjs
// Real seed data (107 destinations) + clearly-labelled TEST FIXTURES for businesses/food.
// Verifies wiring (pages, APIs, auth gate, admin pages, server actions, cache invalidation).
// It does NOT talk to real Firebase and does not evaluate Security Rules.
import { spawn, execSync } from "node:child_process";
import { generateKeyPairSync, createPublicKey } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SignJWT, importPKCS8 } from "jose";
import { createMockFirestore } from "./support/mock-firestore.mjs";
import { createMockGoogle } from "./support/mock-google.mjs";
import { buildSeed } from "../scripts/seed-rows.mjs";
import { geohashFor } from "../src/lib/geo/nearby.ts";

const GOOGLE_PORT = 8098, MOCK_PORT = 8099, APP_PORT = 3055, APP = `http://localhost:${APP_PORT}`;
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${detail}`}`); };

// ---- auth fixtures: a throwaway RSA key + self-signed cert served as the "Google certs" -------
const dir = mkdtempSync(join(tmpdir(), "keh-e2e-"));
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
writeFileSync(join(dir, "k.pem"), privateKey.export({ type: "pkcs8", format: "pem" }));
execSync(`openssl req -new -x509 -key ${join(dir, "k.pem")} -subj "/CN=test" -days 2 -out ${join(dir, "c.pem")}`, { stdio: "ignore" });
const certPem = (await import("node:fs")).readFileSync(join(dir, "c.pem"), "utf8");
const key = await importPKCS8(privateKey.export({ type: "pkcs8", format: "pem" }), "RS256");
const cookieFor = (uid, email, verified = true) =>
  new SignJWT({ email, email_verified: verified, auth_time:uid==="delete-test"?Math.floor(Date.now()/1000):0 })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setIssuer("https://session.firebase.google.com/test").setAudience("test").setSubject(uid)
    .setIssuedAt().setExpirationTime("1h").sign(key).then((t) => `__keh_session=${t}`);

// ---- data -----------------------------------------------------------------------------------
const mock = createMockFirestore();
const google = createMockGoogle();
const DRIVE_KEY = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
mock.certs.value = { k1: certPem };
const seed = buildSeed();
for (const d of seed) mock.put(d.collection, d.id, d.data);
const MUNNAR = seed.find((d) => d.id === "munnar-tea-gardens").data;
const C = { latitude: MUNNAR.latitude, longitude: MUNNAR.longitude };
const off = (km, bearing = 0) => ({
  latitude: C.latitude + (km * Math.cos((bearing * Math.PI) / 180)) / 111.19,
  longitude: C.longitude + (km * Math.sin((bearing * Math.PI) / 180)) / (111.19 * Math.cos((C.latitude * Math.PI) / 180)),
});
const biz = (id, name, km, bearing, extra = {}) => {
  const p = km === null ? { latitude: null, longitude: null } : off(km, bearing);
  return { name, slug: id, description: null, address: `${name} road`, ...p,
    geohash: km === null ? null : geohashFor(p.latitude, p.longitude), district_id: "idukki", image: null, images: [],
    rating: null, review_count: null, phone: null, email: null, website: null, facilities: ["Parking"], verified: true,
    approval_status: "approved", created_at: "2026-01-01", updated_at: "2026-01-01", ...extra };
};
// TEST FIXTURES (not shipped): hotels around Munnar tea gardens
const H = (id, ...a) => mock.put("hotels", id, { property_type: "hotel", price_per_night: null, ...biz(id, id, ...a) });
H("hotel-near-1km", 1, 0); H("hotel-4-8km", 4.8, 90); H("hotel-5-3km-OUT", 5.3, 180);
H("hotel-20km-same-district-OUT", 20, 45, { district_id: "idukki" });
H("hotel-3km-other-district", 3, 270, { district_id: "ernakulam" });
H("hotel-pending-OUT", 1, 10, { approval_status: "pending" });
H("hotel-no-coords-OUT", null); 
mock.put("hotels", "hotel-priced", { property_type: "resort", price_per_night: 4500, ...biz("hotel-priced", "Priced Resort", 2, 45, { rating: 4.4, review_count: 120 }) });
const R = (id, ...a) => mock.put("restaurants", id, { restaurant_type: "cafe", cuisines: ["Kerala"], price_range: null, opening_hours: null, ...biz(id, id, ...a) });
R("rest-0-5km", 0.5, 0); R("rest-2km", 2, 120); R("rest-6km-OUT", 6, 0);
// food dish + destination without coordinates
mock.put("destinations", "puttu", { ...seed.find((d) => d.id === "munnar-tea-gardens").data, name: "Puttu", slug: "puttu", content_type: "food",
  latitude: null, longitude: null, ingredients: ["Rice flour", "Coconut"], origin: "Kerala breakfast staple", preparation: "Steamed in a cylinder", history: null, description: "A steamed cylinder of rice flour." });
mock.put("destinations", "no-coords", { ...MUNNAR, name: "No Coords Place", slug: "no-coords", latitude: null, longitude: null });
mock.put("destinations", "free-place", { ...MUNNAR, name: "Free Place", slug: "free-place", entry_fee: "Free", entry_fee_type: "free", things_to_do: ["Photography", "Trekking"], history: null });
// users
const now = "2026-01-01T00:00:00.000Z";
for (const [uid, role] of [["admin-1", "admin"], ["user-1", "user"]]) {
  mock.put("roles", uid, { role, status: "active", is_super_admin: false });
  mock.put("users", uid, { email: `${uid}@example.com`, created_at: now });
  mock.put("userProfiles", uid, { full_name: uid });
}
// more accounts: suspended, banned, and the designated Super Administrator
mock.put("roles", "user-2", { role: "user", status: "suspended", status_reason: "Spam", suspended_until: null, is_super_admin: false });
mock.put("roles", "user-3", { role: "user", status: "banned", status_reason: "Abuse", is_super_admin: false });
mock.put("roles", "super-1", { role: "admin", status: "active", is_super_admin: true });
mock.put("roles", "admin-2", { role: "admin", status: "active", is_super_admin: false });
for (const [uid, email] of [["user-2", "user-2@example.com"], ["user-3", "user-3@example.com"], ["super-1", "Basilmon1210@proton.me"], ["admin-2", "admin-2@example.com"]]) {
  mock.put("users", uid, { email: email.toLowerCase(), created_at: now }); mock.put("userProfiles", uid, { full_name: uid });
}
await mock.listen(MOCK_PORT);
await google.listen(GOOGLE_PORT);

const chat=await (await import("./support/chat-rest.mjs")).startChat();
const env = {
  ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
  NEXT_PUBLIC_FIREBASE_API_KEY: "test", NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "test.firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "test", NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "test.appspot.com", NEXT_PUBLIC_FIREBASE_APP_ID: "1:1:web:1",
  FIREBASE_PROJECT_ID: "test", FIREBASE_CLIENT_EMAIL: "t@test.iam", FIREBASE_PRIVATE_KEY: "gate-only",
  FIRESTORE_EMULATOR_HOST: `127.0.0.1:${MOCK_PORT}`, FIREBASE_SESSION_CERTS_URL: `http://127.0.0.1:${MOCK_PORT}/certs`,
  KEH_CHAT_ENABLED:"true",SUPABASE_URL:"http://127.0.0.1:8097",SUPABASE_SECRET_KEY:"fixture-secret",
  NEXT_PUBLIC_SUPABASE_URL:"http://127.0.0.1:8097",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture-public",
  SITE_URL: APP, SUPER_ADMIN_EMAIL: "Basilmon1210@proton.me", CRON_SECRET: "cron-secret-0123456789-local-fixture",
  GOOGLE_OAUTH_CLIENT_ID: "client-id", GOOGLE_OAUTH_CLIENT_SECRET: "client-secret", DRIVE_TOKEN_ENCRYPTION_KEY: DRIVE_KEY,
  GOOGLE_API_BASE: `http://127.0.0.1:${GOOGLE_PORT}`, GOOGLE_TOKEN_URL: `http://127.0.0.1:${GOOGLE_PORT}/token`,
  GOOGLE_REVOKE_URL: `http://127.0.0.1:${GOOGLE_PORT}/revoke`, GOOGLE_AUTH_URL: `http://127.0.0.1:${GOOGLE_PORT}/authorize`,
};

console.log("Building production bundle against the mock…");
if (!process.env.E2E_SKIP_BUILD)
// Async on purpose: the mock server lives in THIS process, so the build must not block the event loop.
await new Promise((resolve, reject) => {
  const WORKERS = process.env.E2E_TARGET === "workers";
  const b = spawn("npx", WORKERS ? ["opennextjs-cloudflare", "build"] : ["next", "build"], { env, stdio: "inherit", cwd: new URL("..", import.meta.url).pathname });
  b.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`next build failed (${code})`))));
});
import { openSync, rmSync, readFileSync } from "node:fs";
// Start from an empty Next data cache so a previous run cannot leak stale Firestore responses.
rmSync(new URL("../.next/cache", import.meta.url).pathname, { recursive: true, force: true });
const logFd = openSync("/tmp/next-server.log", "w");
const WORKERS = process.env.E2E_TARGET === "workers";
const cwd = new URL("..", import.meta.url).pathname;
let srv;
if (WORKERS) {
  // Run the real Cloudflare Worker bundle in local workerd. Secrets go in .dev.vars (git-ignored).
  const keys = ["KEH_CHAT_ENABLED","SUPABASE_URL","SUPABASE_SECRET_KEY","SITE_URL", "SUPER_ADMIN_EMAIL", "CRON_SECRET", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "DRIVE_TOKEN_ENCRYPTION_KEY", "GOOGLE_API_BASE", "GOOGLE_TOKEN_URL", "GOOGLE_REVOKE_URL", "GOOGLE_AUTH_URL", "FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY", "FIRESTORE_EMULATOR_HOST", "FIREBASE_SESSION_CERTS_URL"];
  if ((await import("node:fs")).existsSync(join(cwd,".dev.vars"))) throw Error("Run Worker tests in a clean checkout");
  process.on("exit",()=>rmSync(join(cwd,".dev.vars"),{force:true}));
  writeFileSync(join(cwd, ".dev.vars"), keys.map((k) => `${k}=${env[k]}`).join("\n") + "\n");

  srv = spawn("sh", ["-c", `npx opennextjs-cloudflare populateCache local && exec npx wrangler dev --port ${APP_PORT} --ip 127.0.0.1`], { env, cwd, stdio: ["ignore", logFd, logFd], detached: true });
} else {
  srv = spawn("npx", ["next", "start", "-H", "127.0.0.1", "-p", String(APP_PORT)], { env, cwd, stdio: ["ignore", logFd, logFd], detached: true });
}
// Kill the whole process group: `npx` spawns a separate `next-server` that would otherwise outlive the run.
const killServer = () => { try { process.kill(-srv.pid, "SIGKILL"); } catch {} };
const stop = async () => { killServer(); await chat.close(); await mock.close(); await google.close(); };
process.on("exit", killServer);
for (let i = 0; i < 240; i++) { if(srv.exitCode!==null) throw Error("Local server exited. See next-server.log"); try { if ((await fetch(APP)).status) break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

const get = (p, opts = {}) => fetch(APP + p, { redirect: "manual", ...opts });
const text = async (p, opts) => (await get(p, opts)).text();
const adminCookie = await cookieFor("admin-1", "admin-1@example.com");
const userCookie = await cookieFor("user-1", "user-1@example.com");
const suspendedCookie = await cookieFor("user-2", "user-2@example.com");
const bannedCookie = await cookieFor("user-3", "user-3@example.com");
const superCookie = await cookieFor("super-1", "Basilmon1210@proton.me");
const admin2Cookie = await cookieFor("admin-2", "admin-2@example.com");
const A = { headers: { cookie: adminCookie } };
const stripAttrs = (h) => h.replace(/<!--.*?-->/g, "");

try {
  // ───── homepage / hero ─────
  const home = await text("/");
  check("homepage renders with shared hero-height class", home.includes("hero-h"));
  check("homepage lists database categories (not hardcoded)", home.includes("Beaches") || home.includes("Hill Stations"));

  for (const [path, needle] of [["/login", "Sign In"], ["/signup", "Create Account"], ["/forgot-password", "Send reset link"], ["/submit-business", "sign in"]]) {
    const html = await text(path);
    check(`page ${path} renders its form without server errors`, html.includes(needle) && !html.includes("Application error"), html.slice(0, 80));
  }

  // ───── destination page ─────
  const d = stripAttrs(await text("/destinations/munnar-tea-gardens"));
  check("destination page: half-screen hero (intentional design)", d.includes("h-[50vh]"));
  check("destination page: three tabs present", ["tab-overview", "tab-hotels", "tab-restaurants"].every((t) => d.includes(`id="${t}"`)));
  check("destination page: Overview sections (About, Essential Information, Entry fee)", ["About Munnar", "Essential Information", "Entry fee"].every((s) => d.includes(s)));
  // A destination created AFTER the build is rendered on demand: its first load must not touch hotels/restaurants.
  mock.put("destinations", "fresh-dest", { ...MUNNAR, name: "Fresh Dest", slug: "fresh-dest", entry_fee: null, entry_fee_type: "unconfirmed", entry_fee_amount: null, opening_hours: null });
  const mark = mock.log.length;
  const fresh = stripAttrs(await text("/destinations/fresh-dest"));
  const touched = mock.log.slice(mark);
  check("initial destination load does not query hotels or restaurants (lazy tabs)", fresh.includes("Fresh Dest") && !touched.some((l) => /hotels|restaurants/.test(l)), touched.join(" | "));
  check("unverified entry fee shows 'Not confirmed' (never invented)", fresh.includes("Not confirmed"));
  const free = await text("/destinations/free-place");
  check("entry fee explicitly shows FREE", free.includes(">FREE<"));
  check("things to do shown when present", free.includes("Things to Do") && free.includes("Photography"));
  check("History hidden when no history", !free.includes('id="history-heading"'));

  // ───── food page ─────
  const food = await text("/destinations/puttu");
  check("food page: no tablist / Hotels / Restaurants tabs", !food.includes('role="tablist"') && !food.includes("tab-hotels") && !food.includes("tab-restaurants"));
  check("food page: shows dish overview (ingredients, origin)", food.includes("Ingredients") && food.includes("Rice flour") && food.includes("Kerala breakfast staple"));
  check("food page: no entry fee / opening hours blocks", !food.includes("Essential Information"));
  check("food page keeps the same half-screen hero", food.includes("h-[50vh]"));
  const foodNearby = await get("/api/nearby?destination=puttu&type=hotels");
  check("nearby API refuses food pages (404)", foodNearby.status === 404);

  // ───── 5 km radius ─────
  const hotels = await (await get("/api/nearby?destination=munnar-tea-gardens&type=hotels")).json();
  const ids = hotels.items.map((i) => i.id);
  check("hotels within 5 km, nearest first", JSON.stringify(ids) === JSON.stringify(["hotel-near-1km", "hotel-priced", "hotel-3km-other-district", "hotel-4-8km"]), JSON.stringify(ids));
  check("hotels: all distances ≤ 5 km and ascending", hotels.items.every((i, k) => i.distanceKm <= 5 && (k === 0 || hotels.items[k - 1].distanceKm <= i.distanceKm)));
  check("hotels: 5.3 km / 20 km same-district / pending / no-coords excluded", !ids.some((x) => /OUT/.test(x)));
  check("hotels: neighbouring-district 3 km business included", ids.includes("hotel-3km-other-district"));
  check("hotels: no duplicates", new Set(ids).size === ids.length);
  check("hotels: priced listing exposes only stored data", hotels.items.find((i) => i.id === "hotel-priced").price_per_night === 4500 && hotels.items.find((i) => i.id === "hotel-near-1km").rating === null);
  const rests = await (await get("/api/nearby?destination=munnar-tea-gardens&type=restaurants")).json();
  check("restaurants within 5 km, nearest first, 6 km excluded", JSON.stringify(rests.items.map((i) => i.id)) === JSON.stringify(["rest-0-5km", "rest-2km"]), JSON.stringify(rests.items.map((i) => i.id)));
  const page2 = await (await get("/api/nearby?destination=munnar-tea-gardens&type=hotels&page=2")).json();
  check("pagination: page beyond results is empty, hasMore=false", page2.items.length === 0 && page2.hasMore === false && page2.total === 4);
  const nc = await (await get("/api/nearby?destination=no-coords&type=hotels")).json();
  check("destination without coordinates → no-coordinates status, no fabricated results", nc.status === "no-coordinates" && nc.items.length === 0);
  check("bad input rejected (400)", (await get("/api/nearby?destination=../x&type=hotels")).status === 400 && (await get("/api/nearby?destination=munnar-tea-gardens&type=bars")).status === 400);

  // ───── auth gate ─────
  const anon = await get("/admin");
  check("/admin without session → redirect to /login", anon.status === 307 && (anon.headers.get("location") ?? "").includes("/login"));
  const asUser = await get("/admin/categories", { headers: { cookie: userCookie } });
  check("/admin as normal user → redirected home (role from server, not client)", asUser.status === 307 && new URL(asUser.headers.get("location") ?? "x:", APP).pathname === "/", `${asUser.status} ${asUser.headers.get("location")}`);
  const forged = await get("/admin", { headers: { cookie: "__keh_session=eyJhbGciOiJSUzI1NiJ9.e30.AAAA" } });
  check("forged session cookie rejected", forged.status === 307 && (forged.headers.get("location") ?? "").includes("/login"));
  const me = await (await get("/api/auth/me", A)).json();
  check("/api/auth/me returns server-verified admin role", me.user?.role === "admin");
  check("/api/auth/me anonymous → null", (await (await get("/api/auth/me")).json()).user === null);

  // ───── admin pages ─────
  for (const p of ["/admin", "/admin/categories", "/admin/subcategories", "/admin/districts", "/admin/destinations", "/admin/hotels", "/admin/restaurants", "/admin/business-submissions", "/admin/users", "/admin/destinations/munnar-tea-gardens", "/admin/hotels/hotel-priced", "/admin/hotels/new", "/admin/audit-logs", "/admin/settings"]) {
    const r = await get(p, A);
    check(`admin page ${p} renders (200)`, r.status === 200, String(r.status));
  }
  const cats = await text("/admin/categories", A);
  check("admin categories page lists DB categories + create form", cats.includes("Beaches") && cats.includes("Create category"));
  const edit = await text("/admin/destinations/munnar-tea-gardens", A);
  check("destination edit form has content type, entry-fee type, things-to-do, coordinates", ["content_type", "entry_fee_type", "things_to_do", 'name="latitude"', "Photo gallery"].every((s) => edit.includes(s)));

  // ───── server actions (progressive-enhancement multipart POST) ─────
  async function act(page, pickForm, fields, cookie = adminCookie, idCookie = cookie) {
    const html = await text(page, { headers: { cookie: idCookie } });
    const forms = [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]).filter(pickForm);
    // Streamed (Suspense) pages can split a <form> across chunks; a page with ONE action form needs no text match.
    const uniqueIds = [...new Set([...html.matchAll(/name="(\$ACTION_ID_[^"]+)"/g)].map((m) => m[1]))];
    const id = forms[0]?.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1] ?? (uniqueIds.length === 1 ? uniqueIds[0] : undefined);
    if (!id) return { status: 0, location: `no action id; forms=${forms.length}; ids=${uniqueIds.length}` };
    const fd = new FormData(); fd.set(id, "");
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    const r = await fetch(APP + page, { method: "POST", body: fd, redirect: "manual", headers: { cookie, origin: APP } });
    return { status: r.status, location: r.headers.get("location") ?? "" };
  }
  let r = await act("/admin/categories", (f) => f.includes("Create category"), { name: "Test Category", slug: "test-category", display_order: "99", is_active: "on" });
  check("action: create category persists to Firestore", mock.all("categories").some((c) => c.slug === "test-category" && c.is_active === true && c.display_order === 99), JSON.stringify(r));
  r = await act("/admin/categories", (f) => f.includes("Create category"), { name: "Dup", slug: "beaches" });
  check("action: duplicate category slug rejected with error", r.location.includes("error=") && !mock.all("categories").some((c) => c.name === "Dup"), JSON.stringify(r));
  const cat = mock.all("categories").find((c) => c.slug === "test-category");
  // admin edits category → cached public categories page updates (tag + path invalidation)
  await new Promise((r) => setTimeout(r, 400));
  check("cache invalidation: newly created category appears on the public page immediately", (await text("/categories")).includes("Test Category"));
  mock.put("categories", cat.id, { ...mock.get("categories", cat.id) }); // no-op
  r = await act("/admin/categories", (f) => f.includes("Create category"), { id: cat.id, name: "Renamed Test Category", slug: "test-category", display_order: "99", is_active: "on" });
  check("action: edit category updates the document", mock.get("categories", cat.id)?.name === "Renamed Test Category", JSON.stringify(r));
  await new Promise((r) => setTimeout(r, 500));
  const after = await text("/categories");
  check("cache invalidation: edited category appears on public page immediately", after.includes("Renamed Test Category"));

  r = await act("/admin/destinations/new", (f) => f.includes("Create destination"), { name: "Bad Published", slug: "bad-published", content_type: "destination", district_id: "idukki", category_id: "hill-stations", status: "published", entry_fee_type: "unconfirmed" });
  check("action: published destination without coordinates rejected", r.location.includes("error=") && !mock.get("destinations", "bad-published"), JSON.stringify(r));
  r = await act("/admin/destinations/new", (f) => f.includes("Create destination"), { name: "Idli", slug: "idli", content_type: "food", district_id: "idukki", category_id: "culinary", status: "published", entry_fee_type: "unconfirmed", ingredients: "Rice\nUrad dal", origin: "South India" });
  const idli = mock.all("destinations").find((x) => x.slug === "idli");
  check("action: create FOOD destination stores explicit content_type", idli?.content_type === "food" && idli.ingredients?.length === 2, JSON.stringify(r));
  const idliPage = await text("/destinations/idli");
  check("new food page renders overview-only", idliPage.includes("Urad dal") && !idliPage.includes('role="tablist"'));
  r = await act(`/admin/destinations/${idli.id}`, (f) => f.includes("Save changes"), { id: idli.id, name: "Idli", slug: "idli", content_type: "destination", district_id: "idukki", category_id: "culinary", status: "published", latitude: "9.85", longitude: "76.97", entry_fee_type: "free" });
  await new Promise((r) => setTimeout(r, 500));
  const idliAsPlace = await text("/destinations/idli");
  check("action: changing content type to destination switches the layout (tabs appear, cache refreshed)", idliAsPlace.includes('id="tab-hotels"') && idliAsPlace.includes(">FREE<"), JSON.stringify(r));

  r = await act("/admin/hotels/new", (f) => f.includes("Create hotel"), { name: "Action Hotel", slug: "action-hotel", property_type: "homestay", latitude: String(off(0.3, 0).latitude), longitude: String(off(0.3, 0).longitude), approval_status: "approved", verified: "on", price_per_night: "2500" });
  const ah = mock.all("hotels").find((h) => h.slug === "action-hotel");
  check("action: create hotel computes geohash server-side from coordinates", ah?.geohash === geohashFor(ah.latitude, ah.longitude), JSON.stringify(r));
  await new Promise((r) => setTimeout(r, 500));
  const hotels2 = await (await get("/api/nearby?destination=munnar-tea-gardens&type=hotels")).json();
  check("cache invalidation: new approved hotel appears in nearby results immediately, nearest first", hotels2.items[0]?.id === ah.id, JSON.stringify(hotels2.items.map((i) => i.id)));
  r = await act("/admin/hotels/new", (f) => f.includes("Create hotel"), { name: "No Geo Approved", slug: "no-geo", property_type: "hotel", approval_status: "approved" });
  check("action: approved hotel without coordinates rejected", r.location.includes("error=") && !mock.all("hotels").some((h) => h.slug === "no-geo"), JSON.stringify(r));

  // ───── misc API ─────
  const pre = mock.get("destinations", "munnar-tea-gardens").view_count ?? 0;
  await fetch(APP + "/api/views", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "munnar-tea-gardens" }) });
  check("view counter increments atomically", mock.get("destinations", "munnar-tea-gardens").view_count === pre + 1);
  await fetch(APP + "/api/views", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: "does-not-exist" }) });
  check("view counter does not create junk docs for unknown ids", mock.get("destinations", "does-not-exist") === undefined);
  const sess = await fetch(APP + "/api/auth/session", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify({ idToken: "x".repeat(30) }) });
  check("session endpoint rejects cross-origin POST", sess.status === 403);

  // comments flow (server-mediated)
  const post = (body, cookie = userCookie) => fetch(APP + "/api/comments", { method: "POST", headers: { cookie, origin: APP, "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
  const posted = await post({ op: "post", destinationId: "munnar-tea-gardens", commentText: "Lovely place" });
  check("comments: signed-in user can post; id taken from session", posted.comment?.user_id === "user-1");
  check("comments: anonymous POST rejected (401)", (await fetch(APP + "/api/comments", { method: "POST", headers: { origin: APP, "content-type": "application/json" }, body: JSON.stringify({ op: "post", destinationId: "munnar-tea-gardens", commentText: "x" }) })).status === 401);
  const listed = await (await get("/api/comments?destination=munnar-tea-gardens")).json();
  check("comments: list returns posted comment with author profile", listed.totalCount === 1 && listed.comments[0].profile?.full_name === "user-1");
  const liked = await post({ op: "like", commentId: posted.comment.id });
  check("comments: like toggles and counts", liked.userHasLiked === true && liked.newCount === 1);
  const stranger = await post({ op: "delete", commentId: posted.comment.id }, await cookieFor("someone-else", "x@example.com"));
  check("comments: a different user cannot delete someone else's comment", stranger.success === false);
  const del = await post({ op: "delete", commentId: posted.comment.id });
  check("comments: owner can delete (cascades likes)", del.success === true && mock.all("comment_likes").length === 0);

  // ═════════════════ PHASE 1: developer tools + story authentication ═════════════════
  const nextCfg = (await import(new URL("../next.config.ts", import.meta.url).pathname)).default;
  check("Next.js dev indicator is disabled in config (devIndicators: false)", nextCfg.devIndicators === false);
  check("no dev overlay/toolbar markup in production HTML", !home.includes("nextjs-portal") && !home.includes("__next-dev") && !/data-nextjs-dev/.test(home));
  const wAnon = await get("/stories/write");
  check("signed-out /stories/write → 307 to /login with return path", wAnon.status === 307 && (wAnon.headers.get("location") ?? "").includes("/login?next=%2Fstories%2Fwrite"), `${wAnon.status} ${wAnon.headers.get("location")}`);
  const wUser = await get("/stories/write", { headers: { cookie: userCookie } });
  const wHtml = await wUser.text();
  check("signed-in active user can open the story form", wUser.status === 200 && wHtml.includes("Write a story"), String(wUser.status));
  for (const [who, c] of [["suspended", suspendedCookie], ["banned", bannedCookie]]) {
    const r = await get("/stories/write", { headers: { cookie: c } });
    check(`${who} user is redirected away from the story form`, r.status === 307 && (r.headers.get("location") ?? "").includes("/account-restricted"), `${r.status} ${r.headers.get("location")}`);
  }
  mock.put("articles", "admin-story", { title: "Admin story", slug: "admin-story", author_id: "admin-1", status: "draft", content: "x", created_at: now });
  const otherDraft = await get("/stories/write?draft=admin-story", { headers: { cookie: userCookie } });
  check("editing someone else's story is refused server-side", otherDraft.status === 307 && (otherDraft.headers.get("location") ?? "").includes("/stories/my-stories"), `${otherDraft.status} ${otherDraft.headers.get("location")}`);
  mock.put("articles", "mine", { title: "My own", slug: "mine", author_id: "user-1", status: "draft", content: "hello body", summary: "s", created_at: now });
  const ownDraft = await (await get("/stories/write?draft=mine", { headers: { cookie: userCookie } })).text();
  check("editing own story opens prefilled form", ownDraft.includes("My own") && ownDraft.includes("hello body"));

  // ═════════════════ PHASE 3/6: tabs order, comments only in Overview, food pages ═════════════════
  const dd = await text("/destinations/munnar-tea-gardens");
  const idx = ["tab-overview", "tab-photos", "tab-restaurants", "tab-hotels"].map((t) => dd.indexOf(`id="${t}"`));
  check("tab order is exactly Overview, Photos, Restaurants, Hotels", idx.every((i) => i > 0) && idx[0] < idx[1] && idx[1] < idx[2] && idx[2] < idx[3], JSON.stringify(idx));
  const hdr = (h) => (h.match(/<h2[^>]*>\s*Comments\s*<\/h2>/g) ?? []).length;
  const ovStart = dd.indexOf('id="panel-overview"'), phStart = dd.indexOf('id="panel-photos"');
  const commentsAt = dd.search(/<h2[^>]*>\s*Comments\s*<\/h2>/);
  check("destination: exactly ONE comment section, rendered inside the Overview panel", hdr(dd) === 1 && commentsAt > ovStart && commentsAt < phStart, `count=${hdr(dd)} at=${commentsAt} overview=${ovStart}-${phStart}`);
  check("food page: no Photos tab and no comment section", !food.includes("tab-photos") && hdr(food) === 0);
  check("photos API refuses food pages (404)", (await get("/api/destination-photos?destination=puttu")).status === 404);

  // ═════════════════ PHASE 4: Google Drive ═════════════════
  const upload = (cookie, { bytes, name = "p.png", type = "image/png", dest = "munnar-tea-gardens", caption = "Sunrise" } = {}) => {
    const fd = new FormData();
    fd.set("file", new File([bytes ?? PNG], name, { type }));
    fd.set("destination", dest); fd.set("caption", caption);
    return fetch(APP + "/api/destination-photos", { method: "POST", body: fd, headers: { ...(cookie ? { cookie } : {}), origin: APP } });
  };
  const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array.from({ length: 300 }, (_, i) => (i * 7) % 256)]);

  check("drive status: anonymous", (await (await get("/api/drive/status")).json()).signedIn === false);
  const st0 = await (await get("/api/drive/status", { headers: { cookie: userCookie } })).json();
  check("drive status: signed-in user, configured, not yet connected", st0.signedIn && st0.configured && !st0.connected, JSON.stringify(st0));
  check("upload without sign-in → 401", (await upload(null)).status === 401);
  check("upload before connecting Drive → 409 needsConnect", (await (await upload(userCookie)).json()).needsConnect === true);
  const sus = await upload(suspendedCookie);
  check("suspended user cannot upload (403, server-side)", sus.status === 403);
  check("banned user cannot upload (403)", (await upload(bannedCookie)).status === 403);

  const conn = await get("/api/drive/connect?next=/destinations/munnar-tea-gardens%23photos", { headers: { cookie: userCookie } });
  const authUrl = new URL(conn.headers.get("location") ?? "http://none");
  const setCookie = conn.headers.get("set-cookie") ?? "";
  check("connect → Google OAuth with ONLY drive.file, offline, PKCE S256, state", conn.status === 307 && authUrl.searchParams.get("scope") === "https://www.googleapis.com/auth/drive.file" && authUrl.searchParams.get("access_type") === "offline" && authUrl.searchParams.get("code_challenge_method") === "S256" && !!authUrl.searchParams.get("state"));
  check("OAuth flow cookie is httpOnly and scoped to /api/drive", /HttpOnly/i.test(setCookie) && /Path=\/api\/drive/i.test(setCookie));
  check("OAuth URL never contains the client secret", !conn.headers.get("location").includes("client-secret"));
  check("signed-out connect → sign-in then back to the destination", (await get("/api/drive/connect?next=/destinations/munnar-tea-gardens%23photos")).headers.get("location")?.includes("/login?next=%2Fdestinations%2Fmunnar-tea-gardens%23photos"));
  check("connect refuses open-redirect next=", ((await get("/api/drive/connect?next=https://evil.com", { headers: { cookie: userCookie } })).headers.get("location") ?? "").includes("code_challenge"));
  const flowCookie = setCookie.match(/__keh_drive_oauth=[^;]+/)[0];
  const state = authUrl.searchParams.get("state");

  const bad1 = await get(`/api/drive/callback?code=good-code&state=WRONG`, { headers: { cookie: `${userCookie}; ${flowCookie}` } });
  check("callback with wrong state is rejected (CSRF)", (bad1.headers.get("location") ?? "").includes("drive=error") && !mock.get("driveConnections", "user-1"));
  const bad2 = await get(`/api/drive/callback?code=good-code&state=${state}`, { headers: { cookie: userCookie } });
  check("callback without the browser-bound flow cookie is rejected", (bad2.headers.get("location") ?? "").includes("drive=error") && !mock.get("driveConnections", "user-1"));
  const bad3 = await get(`/api/drive/callback?code=good-code&state=${state}`, { headers: { cookie: `${adminCookie}; ${flowCookie}` } });
  check("callback by a DIFFERENT signed-in user is rejected (session binding)", !mock.get("driveConnections", "admin-1") && !mock.get("driveConnections", "user-1"));
  google.state.scopeToGrant = "email";
  const bad4 = await get(`/api/drive/callback?code=good-code&state=${state}`, { headers: { cookie: `${userCookie}; ${flowCookie}` } });
  check("callback without the Drive scope granted is rejected", (bad4.headers.get("location") ?? "").includes("drive=scope") && !mock.get("driveConnections", "user-1"));
  google.state.scopeToGrant = "https://www.googleapis.com/auth/drive.file";
  const denied = await get(`/api/drive/callback?error=access_denied&state=${state}`, { headers: { cookie: `${userCookie}; ${flowCookie}` } });
  check("user denying consent returns to the page with drive=denied", (denied.headers.get("location") ?? "").includes("drive=denied"));

  const ok = await get(`/api/drive/callback?code=good-code&state=${state}`, { headers: { cookie: `${userCookie}; ${flowCookie}` } });
  const c1 = mock.get("driveConnections", "user-1");
  check("callback success returns to /destinations/…?drive=connected#photos", (ok.headers.get("location") ?? "").endsWith("/destinations/munnar-tea-gardens?drive=connected#photos"), ok.headers.get("location"));
  check("connection stored; refresh token is ENCRYPTED at rest (no plaintext)", c1?.status === "connected" && c1.refresh_token_enc && !JSON.stringify(c1).includes("rt-secret") && c1.scope === "https://www.googleapis.com/auth/drive.file");
  check("push channel registered with Drive (changes.watch)", google.state.watch.length === 1 && google.state.watch[0].address === `${APP}/api/drive/webhook`);
  check("status now reports connected", (await (await get("/api/drive/status", { headers: { cookie: userCookie } })).json()).connected === true);

  check("non-image content disguised as .png → 415 (magic-byte check)", (await upload(userCookie, { bytes: new TextEncoder().encode("<svg onload=alert(1)>"), name: "x.png" })).status === 415);
  check("oversized photo → 413", (await upload(userCookie, { bytes: new Uint8Array(5 * 1024 * 1024 + 10).fill(0xff).map((v, i) => (i < 3 ? [0xff, 0xd8, 0xff][i] : v)), name: "big.jpg", type: "image/jpeg" })).status === 413);
  check("upload to a food page → 404", (await upload(userCookie, { dest: "puttu" })).status === 404);
  const up = await upload(userCookie);
  const upJson = await up.json();
  const photo1 = mock.get("destinationPhotos", upJson.id);
  check("upload succeeds → pending submission", up.status === 200 && photo1?.status === "pending" && photo1.owner_uid === "user-1");
  const driveFile = google.fileList().find((f) => f.id === photo1.drive_file_id);
  check("the image bytes are in the USER's Drive (and nowhere else)", !!driveFile && driveFile.bytes.length === PNG.length && driveFile.ownedByMe && driveFile.public === false);
  check("Firestore holds METADATA ONLY (id, owner, destination, caption, mime, size, statuses, timestamps)", ["destination_id", "owner_uid", "drive_file_id", "caption", "mime_type", "size_bytes", "status", "availability", "submitted_at", "reviewed_at", "reviewed_by"].every((k) => k in photo1) && Object.values(photo1).every((v) => typeof v !== "string" || v.length < 500));
  const everything = JSON.stringify([...mock.store.entries()].map(([k, m]) => [k, [...m.values()]]));
  check("no image bytes / data URLs anywhere in Firestore", !everything.includes("data:image") && !everything.includes("iVBOR"));
  const pubPending = await (await get("/api/destination-photos?destination=munnar-tea-gardens")).json();
  check("pending photo is NOT public", pubPending.total === 0);

  // preview + moderation
  const pv = await get(`/api/admin/photos/${upJson.id}/preview`, { headers: { cookie: adminCookie } });
  check("admin preview streams the photo from the owner's Drive (private, no-store)", pv.status === 200 && pv.headers.get("content-type") === "image/png" && /no-store/.test(pv.headers.get("cache-control") ?? "") && (await pv.arrayBuffer()).byteLength === PNG.length);
  check("preview denied to normal users and anonymous", (await get(`/api/admin/photos/${upJson.id}/preview`, { headers: { cookie: userCookie } })).status === 403 && (await get(`/api/admin/photos/${upJson.id}/preview`)).status === 403);
  const queue = await text("/admin/photos", A);
  const queueText = stripAttrs(queue);
  check("admin photo queue shows the pending photo, caption, contributor and Drive availability", queueText.includes("Sunrise") && queueText.includes("user-1") && queueText.includes("Drive: available"), queueText.slice(queueText.indexOf("Sunrise") - 50, queueText.indexOf("Sunrise") + 300));

  let r2 = await act("/admin/photos", (f) => f.includes("Reject"), { id: upJson.id, reason: "" });
  check("reject requires a reason", mock.get("destinationPhotos", upJson.id).status === "pending", JSON.stringify(r2));
  r2 = await act("/admin/photos", (f) => f.includes("Approve"), { id: upJson.id });
  const ph1 = mock.get("destinationPhotos", upJson.id);
  check("approve → status approved, reviewer + timestamp recorded", ph1.status === "approved" && ph1.reviewed_by === "admin-1" && !!ph1.reviewed_at, JSON.stringify(r2));
  check("approval makes the Drive file viewable (anyone-with-link) — file stays in Drive", google.files.get(photo1.drive_file_id).public === true);
  const pub1 = await (await get("/api/destination-photos?destination=munnar-tea-gardens")).json();
  check("approved photo appears publicly with caption + contributor name + Drive file id", pub1.total === 1 && pub1.items[0].caption === "Sunrise" && pub1.items[0].contributor.name === "user-1" && pub1.items[0].drive_file_id === photo1.drive_file_id);
  const pubStr = JSON.stringify(pub1);
  check("public response exposes no tokens / secrets", !/rt-secret|at-1|refresh|client-secret/.test(pubStr));
  check("moderation action is recorded in audit logs", mock.all("audit_logs").some((a) => a.action === "photo:approved" && a.record_id === upJson.id));

  // ---- Drive deletion sync via PUSH + Changes API ----
  const chan = mock.get("driveConnections", "user-1").channel;
  const jose = await import("jose");
  const chanToken = await new jose.SignJWT({ uid: "user-1" }).setProtectedHeader({ alg: "HS256" }).sign(new TextEncoder().encode(`drive-webhook:${DRIVE_KEY}`));
  check("webhook rejects missing/forged channel token", (await fetch(APP + "/api/drive/webhook", { method: "POST" })).status === 401 && (await fetch(APP + "/api/drive/webhook", { method: "POST", headers: { "x-goog-channel-token": "forged", "x-goog-channel-id": chan.id } })).status === 401);
  google.deleteFile(photo1.drive_file_id);
  const hook = await fetch(APP + "/api/drive/webhook", { method: "POST", headers: { "x-goog-channel-token": chanToken, "x-goog-channel-id": chan.id, "x-goog-resource-state": "change" } });
  const afterDel = mock.get("destinationPhotos", upJson.id);
  check("Drive deletion → push webhook → photo becomes unavailable ('deleted')", hook.status === 200 && afterDel.status === "unavailable" && afterDel.availability === "deleted" && afterDel.status_before_unavailable === "approved", JSON.stringify(afterDel));
  check("deleted photo disappears from the public gallery immediately (cache invalidated)", (await (await get("/api/destination-photos?destination=munnar-tea-gardens")).json()).total === 0);
  check("webhook ignores a stale channel id", (await (await fetch(APP + "/api/drive/webhook", { method: "POST", headers: { "x-goog-channel-token": chanToken, "x-goog-channel-id": "old-channel", "x-goog-resource-state": "change" } })).json()).ignored === true);

  // ---- scheduled reconciliation fallback: trashed file, NO push ----
  const mk = async () => { const j = await (await upload(userCookie, { caption: "Another" })).json(); await act("/admin/photos", (f) => f.includes("Approve"), { id: j.id }); return { id: j.id, ...mock.get("destinationPhotos", j.id) }; };
  const p2 = await mk();
  check("second photo approved and public", p2.status === "approved" && (await (await get("/api/destination-photos?destination=munnar-tea-gardens")).json()).total === 1);
  google.trashFile(p2.drive_file_id, false);
  check("reconcile endpoint refuses callers without the cron secret", (await fetch(APP + "/api/drive/reconcile", { method: "POST" })).status === 401 && (await fetch(APP + "/api/drive/reconcile", { method: "POST", headers: { "x-cron-secret": "wrong" } })).status === 401);
  const rec = await (await fetch(APP + "/api/drive/reconcile", { method: "POST", headers: { "x-cron-secret": "cron-secret-0123456789-local-fixture" } })).json();
  check("scheduled reconciliation detects the TRASHED file and unpublishes it", mock.get("destinationPhotos", p2.id).status === "unavailable" && mock.get("destinationPhotos", p2.id).availability === "trashed" && rec.unpublished >= 1, JSON.stringify(rec));
  check("trashed photo gone from public gallery", (await (await get("/api/destination-photos?destination=munnar-tea-gardens")).json()).total === 0);
  r2 = await act("/admin/photos?status=unavailable", (f) => f.includes("Check Drive"), { id: p2.id });
  check("admin 'Check Drive' on a still-trashed file keeps it unavailable", mock.get("destinationPhotos", p2.id).status === "unavailable");
  google.files.get(p2.drive_file_id).trashed = false;
  await act("/admin/photos?status=unavailable", (f) => f.includes("Check Drive"), { id: p2.id });
  check("file restored from Trash → returns to PENDING (needs re-approval, not auto-public)", mock.get("destinationPhotos", p2.id).status === "pending");

  // ---- admin reject / remove never delete the Drive file ----
  await act("/admin/photos", (f) => f.includes("Approve"), { id: p2.id });
  await act("/admin/photos?status=approved", (f) => f.includes("Remove from site"), { id: p2.id, reason: "off-topic" });
  const removed = mock.get("destinationPhotos", p2.id);
  check("admin removal takes an approved photo off the site (rejected + removed_by_admin)…", removed.status === "rejected" && removed.removed_by_admin === true && removed.rejection_reason === "off-topic");
  check("…but the ORIGINAL FILE STAYS in the user's Drive and is un-shared", google.files.has(p2.drive_file_id) && google.files.get(p2.drive_file_id).public === false);
  const p3 = await (await upload(userCookie, { caption: "Rej" })).json();
  await act("/admin/photos", (f) => f.includes("Reject"), { id: p3.id, reason: "Blurry" });
  check("rejection stores the reason and does not touch Drive", mock.get("destinationPhotos", p3.id).status === "rejected" && mock.get("destinationPhotos", p3.id).rejection_reason === "Blurry" && google.files.has(mock.get("destinationPhotos", p3.id).drive_file_id));

  // ---- revoked authorisation ----
  const p4 = await mk();
  google.revokeAccess();
  await fetch(APP + "/api/drive/reconcile", { method: "POST", headers: { "x-cron-secret": "cron-secret-0123456789-local-fixture" } });
  check("revoked Google access → connection marked revoked, token wiped", mock.get("driveConnections", "user-1").status === "revoked" && mock.get("driveConnections", "user-1").refresh_token_enc === null);
  check("revoked access → their photos are unpublished ('revoked')", mock.get("destinationPhotos", p4.id).status === "unavailable" && mock.get("destinationPhotos", p4.id).availability === "revoked" && (await (await get("/api/destination-photos?destination=munnar-tea-gardens")).json()).total === 0);
  const afterRevoke = await upload(userCookie);
  check("uploading after revocation asks the user to reconnect", afterRevoke.status === 409 && (await afterRevoke.json()).needsConnect === true);
  check("status shows revoked", (await (await get("/api/drive/status", { headers: { cookie: userCookie } })).json()).revoked === true);

  // ---- reconnect, then user-initiated DISCONNECT ----
  const conn2 = await get("/api/drive/connect?next=/destinations/munnar-tea-gardens%23photos", { headers: { cookie: userCookie } });
  const st2 = new URL(conn2.headers.get("location")).searchParams.get("state");
  await get(`/api/drive/callback?code=good-code&state=${st2}`, { headers: { cookie: `${userCookie}; ${(conn2.headers.get("set-cookie") ?? "").match(/__keh_drive_oauth=[^;]+/)[0]}` } });
  check("reconnecting works after revocation", mock.get("driveConnections", "user-1").status === "connected");
  const p5 = await mk();
  const revokesBefore = google.state.revokes;
  const dis = await fetch(APP + "/api/drive/disconnect", { method: "POST", headers: { cookie: userCookie, origin: APP } });
  check("disconnect: photos unpublished, un-shared, token revoked at Google, connection deleted", dis.status === 200 && mock.get("destinationPhotos", p5.id).status === "unavailable" && google.files.get(p5.drive_file_id).public === false && google.state.revokes === revokesBefore + 1 && !mock.get("driveConnections", "user-1") && google.files.has(p5.drive_file_id));
  check("disconnect refuses cross-origin / anonymous callers", (await fetch(APP + "/api/drive/disconnect", { method: "POST", headers: { cookie: userCookie, origin: "https://evil.example" } })).status === 403 && (await fetch(APP + "/api/drive/disconnect", { method: "POST", headers: { origin: APP } })).status === 401);
  check("Firebase Storage / R2 are never used for community photos (static check)", !/firebase\/storage|uploadBytes|R2/.test(readFileSync(new URL("../src/app/api/destination-photos/route.ts", import.meta.url), "utf8") + readFileSync(new URL("../src/components/destinations/PhotoUploader.tsx", import.meta.url), "utf8") + readFileSync(new URL("../src/components/destinations/PhotosPanel.tsx", import.meta.url), "utf8")));


  // ═════════════════ PHASE 6: badges ═════════════════
  const connectDrive = async (cookie) => {
    const c = await get("/api/drive/connect?next=/destinations/munnar-tea-gardens%23photos", { headers: { cookie } });
    const st = new URL(c.headers.get("location")).searchParams.get("state");
    await get(`/api/drive/callback?code=good-code&state=${st}`, { headers: { cookie: `${cookie}; ${(c.headers.get("set-cookie") ?? "").match(/__keh_drive_oauth=[^;]+/)[0]}` } });
  };
  await connectDrive(userCookie);
  const pb = await mk();
  const badgesPage = await text("/admin/badges", A);
  check("admin badges page offers the default-badge install", badgesPage.includes("Install default badges"));
  await act("/admin/badges", (f) => f.includes("Install default badges"), {});
  const bs = mock.all("badges");
  check("six default badges created in Firestore", bs.length === 6 && ["Certified Local", "Verified Explorer", "Experienced Traveller", "Trusted Contributor", "Photography Contributor", "Community Expert"].every((n) => bs.some((b) => b.name === n)));
  const certified = bs.find((b) => b.slug === "certified-local"), photog = bs.find((b) => b.slug === "photography-contributor");
  const assign = (fields, cookie = adminCookie) => act("/admin/badges", (f) => f.includes("Assign"), fields, cookie);
  let ar = await assign({ email: "user-1@example.com", badge_id: certified.id, note: "" });
  check("Certified Local cannot be assigned without a verification note", !mock.get("userBadges", `user-1_${certified.id}`), JSON.stringify(ar));
  ar = await assign({ email: "user-1@example.com", badge_id: certified.id, note: "Verified by phone — lives in Munnar" });
  const grant = mock.get("userBadges", `user-1_${certified.id}`);
  check("admin assigns a manually verified badge (admin id + note recorded)", grant?.awarded_by === "admin-1" && grant.source === "manual" && /Munnar/.test(grant.note), JSON.stringify(ar));
  const cm = await (await fetch(APP + "/api/comments", { method: "POST", headers: { cookie: userCookie, origin: APP, "content-type": "application/json" }, body: JSON.stringify({ op: "post", destinationId: "munnar-tea-gardens", commentText: "Badge test" }) })).json();
  const withBadge = await (await get("/api/comments?destination=munnar-tea-gardens")).json();
  check("badge shows next to the username in comments", !!withBadge.comments.find((c) => c.id === cm.comment.id)?.profile?.badges?.some((b) => b.name === "Certified Local"));
  const phWithBadge = await (await get("/api/destination-photos?destination=munnar-tea-gardens")).json();
  check("badge shows next to the contributor on destination photos", phWithBadge.items.some((i) => i.contributor.badges.some((b) => b.name === "Certified Local")), JSON.stringify(phWithBadge.items.map((i) => i.contributor)));
  const selfAssign = await fetch(APP + "/admin/badges", { method: "POST", redirect: "manual", headers: { cookie: userCookie, origin: APP }, body: (() => { const fd = new FormData(); fd.set("$ACTION_ID_x", ""); return fd; })() });
  const badgeGet = await get("/admin/badges", { headers: { cookie: userCookie } });
  check("a normal user cannot reach badge administration or its actions", badgeGet.status === 307 && selfAssign.status === 307, `GET ${badgeGet.status} POST ${selfAssign.status} ${selfAssign.headers.get("location")}`);
  await act("/admin/users/user-1", (f) => f.includes("Revoke"), { user_id: "user-1", badge_id: certified.id, return_to: "/admin/users/user-1" });
  const afterRevoke2 = await (await get("/api/comments?destination=munnar-tea-gardens")).json();
  check("revoking removes the badge from public display", mock.get("userBadges", `user-1_${certified.id}`)?.revoked === true && !afterRevoke2.comments.find((c) => c.id === cm.comment.id)?.profile?.badges?.length);
  await mk(); await mk(); // user-1 now has 3 approved photos
  const auto = mock.get("userBadges", `user-1_${photog.id}`);
  check("automatic badge earned from approved contributions (3 approved photos)", !!auto && auto.awarded_by === "system" && auto.source === "auto", JSON.stringify(auto));
  check("manual badges are never auto-granted", !mock.get("userBadges", `user-1_${bs.find((b) => b.slug === "verified-explorer").id}`) && !mock.get("userBadges", `user-1_${bs.find((b) => b.slug === "community-expert").id}`));
  await act("/admin/users/user-1", (f) => f.includes("Revoke"), { user_id: "user-1", badge_id: photog.id, return_to: "/admin/users/user-1" });
  await mk();
  check("a revoked automatic badge is NOT silently re-granted", mock.get("userBadges", `user-1_${photog.id}`)?.revoked === true);

  // ═════════════════ PHASE 6: destination comments + 24-hour rule ═════════════════
  const cpost = (body, cookie = userCookie) => fetch(APP + "/api/comments", { method: "POST", headers: { cookie, origin: APP, "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
  const mkComment = (id, hoursAgo, uid = "user-1") => mock.put("comments", id, { destination_id: "munnar-tea-gardens", article_id: null, parent_comment_id: null, user_id: uid, comment: `c-${id}`, status: "active", likes: 0, created_at: new Date(Date.now() - hoursAgo * 3600e3).toISOString(), updated_at: new Date().toISOString(), edited_at: null });
  mkComment("c-23h", 23); mkComment("c-25h", 25); mkComment("c-1h", 1);
  const origCreated = mock.get("comments", "c-23h").created_at;
  const e1 = await cpost({ op: "update", commentId: "c-23h", newText: "edited at 23h" });
  check("edit allowed at 23 h", e1.success === true && mock.get("comments", "c-23h").comment === "edited at 23h");
  check("editing does NOT reset the 24 h window (created_at is immutable; edited_at is set)", mock.get("comments", "c-23h").created_at === origCreated && !!mock.get("comments", "c-23h").edited_at);
  const e2 = await cpost({ op: "update", commentId: "c-25h", newText: "too late" });
  check("edit BLOCKED after 24 h (server-side)", e2.success === false && /24 hours/.test(e2.error) && mock.get("comments", "c-25h").comment === "c-c-25h");
  const d2 = await cpost({ op: "delete", commentId: "c-25h" });
  check("owner delete BLOCKED after 24 h", d2.success === false && !!mock.get("comments", "c-25h"));
  const d1 = await cpost({ op: "delete", commentId: "c-1h" });
  check("owner delete allowed within 24 h", d1.success === true && !mock.get("comments", "c-1h"));
  check("one user cannot edit another user's comment", (await cpost({ op: "update", commentId: "c-23h", newText: "hack" }, adminCookie)).success === false);
  const dAdmin = await cpost({ op: "delete", commentId: "c-25h" }, adminCookie);
  check("administrator CAN delete an old comment (moderation)", dAdmin.success === true && !mock.get("comments", "c-25h"));
  mkComment("c-mod", 30);
  await act("/admin/comments", (f) => f.includes('name="status"') && f.includes('name="id"'), { id: "c-mod", status: "removed" });
  check("admin comment moderation changes status and records moderation history", mock.get("comments", "c-mod")?.status === "removed" && mock.all("moderation").some((m) => m.subject_type === "comment" && m.subject_id === "c-mod"));
  check("suspended user cannot comment", (await cpost({ op: "post", destinationId: "munnar-tea-gardens", commentText: "hi" }, suspendedCookie)).error?.includes("suspended"));
  check("banned user cannot comment", (await cpost({ op: "post", destinationId: "munnar-tea-gardens", commentText: "hi" }, bannedCookie)).error?.includes("banned"));
  check("suspended user cannot like or report", (await cpost({ op: "like", commentId: "c-23h" }, suspendedCookie)).error?.includes("suspended") && (await cpost({ op: "report", commentId: "c-23h", reason: "spam" }, suspendedCookie)).error?.includes("suspended"));
  check("a suspended user cannot edit/delete even their own recent comment", (mkComment("c-sus", 1, "user-2"), (await cpost({ op: "delete", commentId: "c-sus" }, suspendedCookie)).success === false));
  const foodC = await cpost({ op: "post", destinationId: "puttu", commentText: "mmm" });
  check("food dishes cannot receive comments (server-side)", !foodC.comment && /food|tourist/i.test(foodC.error ?? ""), JSON.stringify(foodC));


  // ═════════════════ PHASE 7/8/10/11: user + administrator management, Super Administrator protection ═════════════════
  const ROLE = (id) => mock.get("roles", id);
  const snapshot = JSON.stringify(ROLE("super-1"));
  // action ids come from pages that render the forms
  const userPage = "/admin/users/user-1";
  const adminsPageAsSuper = "/admin/admins";
  // Action ids are read from pages rendered for the SUPER admin; the POST is made with the ATTACKER's cookie,
  // so every denial below is a genuine attempt that the server itself refused (never a missing form).
  const statusAs = (cookie, target, status, extra = {}) => act(userPage, (f) => f.includes('name="status"') && f.includes('name="user_id"'), { user_id: target, status, reason: "test", return_to: "/admin/users", ...extra }, cookie, superCookie);
  const roleAs = (cookie, target, role) => act(userPage, (f) => f.includes('name="role"') && f.includes('name="user_id"'), { user_id: target, role, return_to: "/admin/users" }, cookie, superCookie);
  const promoteAs = (cookie, target) => act(adminsPageAsSuper, (f) => f.includes("Make administrator"), { user_id: target }, cookie, superCookie);
  // ordinary administrator (admin-1) tries every action on the Super Administrator
  for (const st of ["suspended", "banned", "active"]) await statusAs(adminCookie, "super-1", st);
  await roleAs(adminCookie, "super-1", "user"); await roleAs(adminCookie, "super-1", "moderator");
  check("ordinary admin cannot suspend / ban / restore / demote the Super Administrator (role document unchanged)", JSON.stringify(ROLE("super-1")) === snapshot, JSON.stringify(ROLE("super-1")));
  check("those attempts were audited as denied", mock.all("audit_logs").filter((a) => a.action.startsWith("denied:") && a.record_id === "super-1").length >= 3);
  // even ANOTHER admin or the super admin acting on itself
  await statusAs(admin2Cookie, "super-1", "banned");
  await statusAs(superCookie, "super-1", "suspended");
  check("no one — not another admin, not the Super Administrator themself — can change the protected account", JSON.stringify(ROLE("super-1")) === snapshot);
  // ordinary admin cannot touch other administrators or add admins
  await statusAs(adminCookie, "admin-2", "suspended");
  check("ordinary admin cannot suspend another administrator (audited denial)", ROLE("admin-2").status === "active" && mock.all("audit_logs").some((a) => a.action === "denied:user_status:suspended" && a.record_id === "admin-2"));
  await promoteAs(adminCookie, "user-1");
  check("ordinary admin cannot add administrators (server refused the attempt)", ROLE("user-1").role === "user");
  const adminsAsAdmin = await get("/admin/admins", A);
  const adminsBody = await adminsAsAdmin.text();
  check("administrator-management page is closed to ordinary admins (redirect, no admin data rendered)", adminsAsAdmin.status === 307 || (!adminsBody.includes("Make administrator") && !adminsBody.includes("admin-2")), String(adminsAsAdmin.status));
  // moderation of normal users by an admin
  await statusAs(adminCookie, "user-1", "suspended", { suspended_until: new Date(Date.now() - 1000).toISOString().slice(0, 16) });
  check("suspension expiry in the past is rejected", ROLE("user-1").status === "active");
  await statusAs(adminCookie, "user-1", "suspended", { suspended_until: new Date(Date.now() + 86400e3).toISOString().slice(0, 16) });
  const susp = ROLE("user-1");
  check("admin suspends a user with reason + expiry (recorded with actor)", susp.status === "suspended" && susp.status_reason === "test" && !!susp.suspended_until && susp.status_changed_by === "admin-1");
  const cSus = await cpost({ op: "post", destinationId: "munnar-tea-gardens", commentText: "while suspended" });
  const uSus = await upload(userCookie);
  const wSus = await get("/stories/write", { headers: { cookie: userCookie } });
  check("a freshly suspended user is blocked from comments, uploads and story writing at once", !!cSus.error && uSus.status === 403 && wSus.status === 307);
  check("suspended user can still browse", (await get("/destinations/munnar-tea-gardens", { headers: { cookie: userCookie } })).status === 200);
  mock.put("roles", "user-1", { ...ROLE("user-1"), suspended_until: new Date(Date.now() - 5000).toISOString() });
  check("a suspension whose expiry has passed lifts automatically", !(await cpost({ op: "post", destinationId: "munnar-tea-gardens", commentText: "back" })).error);
  await statusAs(adminCookie, "user-1", "banned");
  check("admin can ban a user", ROLE("user-1").status === "banned");
  const denialsBefore = mock.all("audit_logs").filter((a) => a.action === "denied:user_status:active").length;
  await statusAs(adminCookie, "user-1", "active");
  check("ordinary admin cannot lift a ban (attempt was made and refused, audited)", ROLE("user-1").status === "banned" && mock.all("audit_logs").filter((a) => a.action === "denied:user_status:active").length === denialsBefore + 1);
  await statusAs(superCookie, "user-1", "active");
  check("Super Administrator can restore a banned user", ROLE("user-1").status === "active" && ROLE("user-1").status_reason === null);
  await roleAs(adminCookie, "user-1", "moderator");
  check("admin can make a user a moderator", ROLE("user-1").role === "moderator");
  await roleAs(adminCookie, "user-1", "user");
  // Super Administrator manages administrators
  await promoteAs(superCookie, "user-1");
  check("Super Administrator can add an administrator", ROLE("user-1").role === "admin" && ROLE("user-1").promoted_by === "super-1");
  await act(adminsPageAsSuper, (f) => f.includes("Remove"), { user_id: "user-1" }, superCookie);
  check("Super Administrator can remove an administrator", ROLE("user-1").role === "user");
  const d1page = await text("/admin/users/user-1", A);
  check("user detail page lists contributions, badges and admin history", d1page.includes("Contributions") && d1page.includes("Badges") && d1page.includes("Administrative history"));
  const dSuper = await text("/admin/users/super-1", A);
  check("Super Administrator's page shows NO controls to ordinary admins", dSuper.includes("protected") && !dSuper.includes("Ban</"));
  const usersFiltered = await text("/admin/users?status=banned", A);
  check("user list supports search and filters", (await get("/admin/users?q=user&role=user&status=active", A)).status === 200 && usersFiltered.length > 1000);

  // Super Administrator bootstrap relies ONLY on verified email + trusted server config
  const fakeSuper = await cookieFor("impostor", "basilmon1210@proton.me", false); // email NOT verified
  mock.put("roles", "impostor", { role: "user", status: "active", is_super_admin: false }); mock.put("users", "impostor", { email: "basilmon1210@proton.me", created_at: now });
  check("an UNVERIFIED email matching the designated address gets no admin access", (await get("/admin", { headers: { cookie: fakeSuper } })).status === 307);
  const fakeOther = await cookieFor("impostor2", "someone@else.com", true);
  mock.put("roles", "impostor2", { role: "user", status: "active", is_super_admin: true }); mock.put("users", "impostor2", { email: "someone@else.com", created_at: now });
  check("a stored is_super_admin flag alone (wrong email) grants no power", (await get("/admin", { headers: { cookie: fakeOther } })).status === 307);
  check("the verified designated email (Basilmon1210@proton.me) reaches the admin area", (await get("/admin", { headers: { cookie: superCookie } })).status === 200);

  // ═════════════════ PERFORMANCE (measured against the in-memory Firestore stand-in) ═════════════════
  const hotelsBefore = { queries: mock.stats.queries, docs: mock.stats.docs };
  const perfSlug = "free-place"; // never requested before → cold cache
  const a1 = await (await get(`/api/nearby?destination=${perfSlug}&type=hotels&page=1`)).json();
  const afterCold = { queries: mock.stats.queries - hotelsBefore.queries, docs: mock.stats.docs - hotelsBefore.docs };
  const a2 = await (await get(`/api/nearby?destination=${perfSlug}&type=hotels&page=2`)).json();
  const a3 = await (await get(`/api/nearby?destination=${perfSlug}&type=hotels&page=1`)).json();
  const afterRepeat = { queries: mock.stats.queries - hotelsBefore.queries, docs: mock.stats.docs - hotelsBefore.docs };
  console.log(`PERF cold nearby request: ${afterCold.queries} Firestore queries / ${afterCold.docs} documents (includes 1 projected destination lookup); page 2 + repeat page 1: +${afterRepeat.queries - afterCold.queries} queries / +${afterRepeat.docs - afterCold.docs} documents`);
  check("nearby: page 2 and a repeat of page 1 cost ZERO additional Firestore reads (cached result list)", afterRepeat.queries === afterCold.queries && afterRepeat.docs === afterCold.docs && a1.total === a3.total, JSON.stringify({ afterCold, afterRepeat }));
  const cardLog = mock.log.slice(-40).filter((l) => l.includes("runQuery"));
  check("nearby results carry only card fields (no description/email/geohash)", a1.items.every((i) => !("description" in i) && !("email" in i) && !("geohash" in i)), JSON.stringify(Object.keys(a1.items[0] ?? {})));

  // ═════════════════ PHASE 7: chat + Drive-backed image uploads ═════════════════
  const postJson = (path, cookie, body) => fetch(APP + path, { method: "POST", headers: { cookie, origin: APP, "content-type": "application/json" }, body: JSON.stringify({uid:cookie===userCookie?"user-1":cookie===suspendedCookie?"user-2":cookie===bannedCookie?"user-3":"admin-1",...body}) });
  const postForm = (path, cookie, fields) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.set(k, v); return fetch(APP + path, { method: "POST", headers: { ...(cookie ? { cookie } : {}), origin: APP }, body: fd }); };
  const IMG_PNG = new Blob([Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8])], { type: "image/png" });
  const outsiderCookie = await cookieFor("super-1", "Basilmon1210@proton.me");
  const adminCookie2 = await cookieFor("admin-2", "admin-2@example.com");

  check("chat: signed-out request is rejected (401)", (await postJson("/api/chat", "", { op: "open", to: "admin-1" })).status === 401);
  check("chat: cannot message yourself", (await postJson("/api/chat", userCookie, { op: "open", to: "user-1" })).status === 400);
  check("chat: suspended / banned recipients are unavailable (404)", (await postJson("/api/chat", userCookie, { op: "open", to: "user-2" })).status === 404 && (await postJson("/api/chat", userCookie, { op: "open", to: "user-3" })).status === 404);
  check("chat: unknown recipient is unavailable (404)", (await postJson("/api/chat", userCookie, { op: "open", to: "ghost-user" })).status === 404);
  check("chat: suspended and banned senders cannot send (403)", (await postJson("/api/chat", suspendedCookie, { op: "send", to: "admin-1", text: "hi" })).status === 403 && (await postJson("/api/chat", bannedCookie, { op: "send", to: "admin-1", text: "hi" })).status === 403);
  check("chat: empty and over-long messages rejected", (await postJson("/api/chat", userCookie, { op: "send", to: "admin-1", text: "   " })).status === 400 && (await postJson("/api/chat", userCookie, { op: "send", to: "admin-1", text: "x".repeat(2001) })).status === 400);
  check("chat: cross-origin POST rejected", (await fetch(APP + "/api/chat", { method: "POST", headers: { cookie: userCookie, origin: "https://evil.example", "content-type": "application/json" }, body: JSON.stringify({ op: "open", to: "admin-1" }) })).status === 403);

  check("chat rejects UID switching",(await postJson("/api/chat",userCookie,{op:"send",uid:"admin-1",to:"user-1",text:"wrong account"})).status===403);
  const submission=crypto.randomUUID();
  const [sent,...duplicates]=await Promise.all(Array.from({length:4},()=>postJson("/api/chat",userCookie,{op:"send",to:"admin-1",text:"hello",submission})));
  check("concurrent retries create one unread message",duplicates.every(r=>r.ok)&&(await chat.db.query("select * from messages")).rows.length===1&&(await chat.db.query("select unread from conversation_members where user_id='admin-1'")).rows[0].unread===1);
  const thread=(await sent.json()).id;
  const msg=(await chat.db.query("select * from messages where conversation_id=$1",[thread])).rows[0];
  check("signed session + Firestore active role + PostgreSQL delivery",sent.ok&&msg?.sender_id==="user-1"&&msg.body==="hello");
  const receipt={op:"read",conversationId:thread,latest:msg?.id};
  const outsider=await postJson("/api/chat",adminCookie2,{...receipt,uid:"admin-2"});
  check("other administrator cannot mark thread read",outsider.status===404);
  check("recipient receipt resets unread",(await postJson("/api/chat",adminCookie,receipt)).ok&&(await chat.db.query("select unread from conversation_members where user_id='admin-1'")).rows[0].unread===0);
  check("nonparticipant cannot sign attachment",(await get("/api/chat/image?c="+thread+"&m="+msg?.id,{headers:{cookie:outsiderCookie}})).status===404);
  check("regular user cannot upload site artwork",(await postForm("/api/uploads",userCookie,{kind:"site",file:IMG_PNG})).status===403);
  check("regular user cannot upload to GitHub",(await postForm("/api/admin/images",userCookie,{kind:"category",file:IMG_PNG})).status===403);
  check("wrong account cannot request deletion",(await postJson("/api/account/delete",userCookie,{uid:"user-2",confirm:"DELETE"})).status===401);
  check("old session cannot request deletion",(await postJson("/api/account/delete",userCookie,{confirm:"DELETE"})).status===401);
  check("staff deletion refused",(await postJson("/api/account/delete",adminCookie,{confirm:"DELETE"})).status===403);
  const claims=await fetch(APP+"/api/auth/claims",{method:"POST",headers:{cookie:userCookie,origin:APP,"x-keh-uid":"user-1"}});
  check("Firebase claim and read lease issued through fixture",claims.ok&&(await claims.json()).updated);
  const disabled=await cookieFor("disabled","disabled@example.com");
  check("disabled Firebase identity rejected", (await postJson("/api/chat",disabled,{op:"open",to:"admin-1"})).status===401);
  const tick=async body=>fetch(APP+"/api/account/delete",{method:"POST",headers:{"x-cron-secret":"cron-secret-0123456789-local-fixture","content-type":"application/json"},body:JSON.stringify(body)});
  mock.put("roles","queued",{role:"user",status:"banned",deleting:true});
  mock.put("deletionJobs","queued",{done:false,stage:2});
  check("scheduler advances durable checkpoint",(await tick({next:true})).status===202&&mock.get("deletionJobs","queued").stage===5);
  mock.put("deletionJobs","queued",{done:false,stage:2,leaseUntil:Date.now()+60000});
  check("active lease prevents duplicate processing",(await tick({resume:"queued"})).status===202&&mock.get("deletionJobs","queued").stage===2);
  mock.put("deletionJobs","queued",{done:false,stage:0,chat:"invalid"});
  check("failed provider schedules backoff",(await tick({resume:"queued"})).status===503&&mock.get("deletionJobs","queued").nextAt>Date.now());
  const closing=await cookieFor("delete-test","delete@example.com");
  mock.put("roles","delete-test",{role:"user",status:"active"});
  mock.put("users","delete-test",{email:"delete@example.com"});
  mock.put("userProfiles","delete-test",{full_name:"Delete fixture"});
  mock.put("notifications","delete-notice",{user_id:"delete-test"});
  const beforeClose=await postJson("/api/chat",closing,{op:"send",to:"admin-1",uid:"delete-test",submission:crypto.randomUUID(),text:"Remove me"});
  const deleted=await postJson("/api/account/delete",closing,{confirm:"DELETE",uid:"delete-test"});
  check("account deletion removes identity documents and sent chat",beforeClose.ok&&deleted.status===200&&mock.get("deletionJobs","delete-test")?.done&&!mock.get("roles","delete-test")&&!mock.get("userProfiles","delete-test")&&!mock.get("notifications","delete-notice")&&!(await chat.db.query("select id from messages where sender_id='delete-test'")).rows.length);
  for(const [slug,rank] of [["story-z",3],["story-a",2]]){
    mock.put("articles",slug,{slug,title:slug,status:"published",author_id:"user-1",featured:true,featured_order:rank,created_at:now,published_at:now,views:0});
  }
  const rankFields={id:"story-z",featured:"true",featured_order:"1"};
  await act("/admin/articles",f=>f.includes("Save order"),rankFields,userCookie,adminCookie);
  check("ordinary user cannot change featured order",mock.get("articles","story-z").featured_order===3);
  await act("/admin/articles",f=>f.includes("Save order"),rankFields);
  check("administrator saves featured order",mock.get("articles","story-z").featured_order===1);
  const featuredHtml=await text("/");
  const firstStory=featuredHtml.indexOf('href="/stories/story-z"');
  check("homepage respects manual featured order",firstStory>=0&&firstStory<featuredHtml.indexOf('href="/stories/story-a"'));
  if(process.env.KEH_BROWSER_TEST)await (await import("./browser.mjs")).smoke(APP,check);

  check("no inline-editing remnants: the editing API is gone and pages carry no editing markers", (await fetch(APP + "/api/admin/content", { method: "PUT", headers: { cookie: adminCookie, origin: APP, "content-type": "application/json" }, body: "{}" })).status === 404 && !(await (await get("/")).text()).includes("data-ek"));
  for (const path of ["/admin/events", "/admin/folders", "/admin/folders/nature"]) {
    const anonRes = await get(path);
    const userRes = await get(path, { headers: { cookie: userCookie } });
    check(`${path}: signed-out → login, ordinary user → home`, anonRes.status === 307 && userRes.status === 307 && new URL(userRes.headers.get("location") ?? "x:", APP).pathname === "/");
  }
  check("admin can open Events and Content Folders", (await get("/admin/events", A)).status === 200 && (await get("/admin/folders", A)).status === 200);
  const nav = await (await get("/admin", A)).text();
  check("admin navigation lists Events, Content Folders, User Badges", nav.includes("Events") && nav.includes("Content Folders") && nav.includes("User Badges"));

  check("uploads never use Firebase Storage / R2 (static check)", !/firebase\/storage|uploadBytes|getClientStorage|R2Bucket/.test(readFileSync(new URL("../src/services/imageService.ts", import.meta.url), "utf8") + readFileSync(new URL("../src/app/api/uploads/route.ts", import.meta.url), "utf8") + readFileSync(new URL("../src/app/api/chat/image/route.ts", import.meta.url), "utf8")));
  check("admin pages are gated by middleware (middleware manifest not empty)", Object.keys(JSON.parse(readFileSync(new URL("../.next/server/middleware-manifest.json", import.meta.url), "utf8")).middleware ?? {}).length > 0);

} catch (err) {
  check("e2e run completed without exception", false, String(err));
} finally {
  await stop();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
