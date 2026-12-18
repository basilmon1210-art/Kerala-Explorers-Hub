// After cf:build and wrangler deploy --dry-run --outdir .open-next/check,
// run: node --experimental-strip-types tests/worker-rendering.mjs
// workerd handles requests to the actual Worker. No external services are reachable.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { convertV4MiniflareOptions, Miniflare, Response } from "miniflare";
import { jwtVerify, SignJWT } from "jose";
import { createMockFirestore } from "./support/mock-firestore.mjs";

const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const manifest = JSON.parse(readFileSync(".next/prerender-manifest.json", "utf8"));
for (const path of ["/", "/categories", "/districts", "/destinations", "/stories", "/search", "/sitemap.xml"]) {
  assert.ok(!manifest.routes[path], path + " was prerendered");
}
assert.ok(manifest.routes["/robots.txt"]);
assert.equal(config.vars.KEH_CHAT_ENABLED, "false");
const db = createMockFirestore();
const date = "2026-01-01T00:00:00.000Z";
const relation = { district_id: "d", category_id: "c", updated_at: date, status: "published", featured: true };
db.put("districts", "d", { name: "Test District", slug: "district", updated_at: date });
db.put("categories", "c", { name: "Test Category", slug: "category", is_active: true, updated_at: date });
db.put("subcategories", "sub", { name: "Test Subcategory", slug: "sub", category_id: "c" });
db.put("destinations", "dest", { ...relation, subcategory_id: "sub", name: "Test Destination", slug: "destination" });
db.put("articles", "a", { ...relation, author_id: "author", title: "Test Story", slug: "story", content: "Story text" });
db.put("articles", "draft", { ...relation, status: "draft", title: "Private draft", slug: "private-draft" });
for (const uid of ["author", "staff", "member"]) {
  db.put("userProfiles", uid, { full_name: "Fixture " + uid });
  db.put("users", uid, { email: uid + "@example.invalid", created_at: date });
  db.put("roles", uid, { role: uid === "staff" ? "admin" : "user", status: "active" });
}
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const key = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const cert = execFileSync("sh", ["-c", "cat | openssl req -new -x509 -key /dev/stdin -subj /CN=fixture -days 1"],
  { input: key, encoding: "utf8" });
const tokenFor = (uid) => new SignJWT({ auth_time: Math.floor(Date.now() / 1000), email_verified: true })
  .setProtectedHeader({ alg: "RS256", kid: "test" }).setIssuer("https://session.firebase.google.com/test")
  .setAudience("test").setSubject(uid).setIssuedAt().setExpirationTime("5m").sign(privateKey);

const email = "test@example.invalid";
const accessToken = "mock-bearer";
const calls = { oauth: 0, deleted: [], blocked: [] };
const queries = [];
await db.listen(0);
const loopback = "http://127.0.0.1:" + db.server.address().port;
const withKV = process.argv.includes("--kv");
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: [{ type: "ESModule", path: resolve(".open-next/check/worker.js") }],
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags,
  cf: false,
  kvNamespaces: withKV ? ["KEH_CACHE"] : [],
  bindings: {
    FIREBASE_PROJECT_ID: "test", FIREBASE_CLIENT_EMAIL: email, FIREBASE_PRIVATE_KEY: key.replace(/\n/g, "\\n"),
    KEH_CHAT_ENABLED: config.vars.KEH_CHAT_ENABLED, SUPABASE_URL: "https://chat.invalid", SUPABASE_SECRET_KEY: "mock-only",
  },
  outboundService: async (request) => {
    const { hostname, pathname } = new URL(request.url);
    if (request.url === "https://oauth2.googleapis.com/token") {
      calls.oauth++;
      const assertion = new URLSearchParams(await request.text()).get("assertion");
      await jwtVerify(assertion, publicKey, { issuer: email, audience: request.url });
      return Response.json({ access_token: accessToken, expires_in: 3600 });
    }
    if (hostname === "www.googleapis.com" && pathname.endsWith("/publicKeys")) return Response.json({ test: cert });
    if (hostname === "chat.invalid" && /^\/rest\/v1\/(chat_access|rpc\/chat_(detach|prune))$/.test(pathname))
      return Response.json(null);
    assert.ok(request.headers.get("authorization") === "Bearer " + accessToken);
    if (hostname === "identitytoolkit.googleapis.com") {
      const body = await request.json();
      if (pathname === "/v1/projects/test:createSessionCookie") {
        const { payload } = await jwtVerify(body.idToken, publicKey);
        return Response.json({ sessionCookie: await tokenFor(payload.sub) });
      }
      if (pathname.endsWith("/accounts:lookup")) return Response.json({ users: [{ localId: body.localId[0] }] });
      if (pathname.endsWith("/accounts:delete")) {
        calls.deleted.push(body.localId);
        return Response.json({});
      }
    }
    if (hostname === "firestore.googleapis.com" && pathname.startsWith("/v1/projects/test/")) {
      const body = request.method === "GET" ? undefined : await request.text();
      if (pathname.endsWith(":runQuery")) queries.push(JSON.parse(body).structuredQuery.from[0].collectionId);
      const res = await fetch(loopback + pathname, { method: request.method, body, redirect: "error" });
      return Response.json(await res.json(), { status: res.status });
    }
    calls.blocked.push(hostname);
    return new Response(null, { status: 502 });
  },
}));

// Miniflare sends the local listener as Host. Next normalizes 127.0.0.1 to localhost.
const origin = "https://localhost:" + (await mf.ready).port;
async function visit(path, expected, init = {}) {
  const res = await mf.dispatchFetch(origin + path, { ...init, headers: { "x-forwarded-proto": "https", ...init.headers }, redirect: "manual" });
  const text = await res.text();
  console.log(res.status, path);
  assert.equal(res.status, expected, path);
  assert.ok(!/Dynamic server usage|DYNAMIC_SERVER_USAGE|NEXT_HTTP_ERROR_FALLBACK|NEXT_REDIRECT|Firebase service account is not configured|Private draft|BEGIN PRIVATE KEY|mock-bearer|mock-only/.test(text), path);
  return { text, headers: res.headers };
}
const post = (body, cookie = "") => ({
  method: "POST", headers: { "content-type": "application/json", origin, cookie }, body: JSON.stringify(body),
});
async function login(uid) {
  const { text, headers } = await visit("/api/auth/session", 200, post({ idToken: await tokenFor(uid) }));
  assert.equal(JSON.parse(text).next, uid === "staff" ? "/admin" : "/");
  const session = headers.getSetCookie().find((s) => s.startsWith("__keh_session="));
  assert.ok(session && /httponly/i.test(session) && /secure/i.test(session));
  return session.split(";")[0];
}

try {
  for (const [path, needles] of [
    ["/", ["Test District", "Test Category", "Test Destination", "Test Story"]],
    ["/categories", ["Test Category"]],
    ["/categories/category", ["Test Subcategory", "Test Destination"]],
    ["/districts", ["Test District"]],
    ["/districts/district", ["Test Destination"]],
    ["/destinations", ["Test Destination"]],
    ["/destinations/destination", ["Test Destination"]],
    ["/search?q=Test", ["Test Destination"]],
    ["/stories", ["Test Story"]],
    ["/stories/story", ["Story text", "<title>Test Story"]],
    ["/profile/author", ["Fixture author"]],
    ["/login", ["Sign in"]],
    ["/sitemap.xml", ["/categories/category</loc>", "/districts/district</loc>", "/destinations/destination</loc>", "/stories/story</loc>"]],
  ]) {
    const { text, headers } = await visit(path, 200);
    for (const needle of needles) assert.ok(text.includes(needle), path + " missing " + needle);
    if (path === "/sitemap.xml") assert.match(headers.get("content-type"), /xml/);
    if (path === "/") assert.match(headers.get("cache-control"), /no-store/);
  }
  assert.equal(db.get("articles", "a").views, 1, "the view counter should run once");
  const beforeRepeat = db.log.length;
  await visit("/categories", 200);
  await visit("/districts", 200);
  await visit("/sitemap.xml", 200);
  assert.equal(db.log.length, beforeRepeat, "warm taxonomy and sitemap should need no fresh queries");
  assert.equal(calls.oauth, 1, "all public pages should reuse the same OAuth token");
  for (const col of ["districts", "categories", "subcategories"])
    assert.equal(queries.filter(c => c === col).length, 1, col);
  console.log("Warm repeats added 0 queries. Public OAuth exchanges:", calls.oauth);
  const anon = await visit("/admin", 307);
  assert.ok(anon.headers.get("location")?.includes("/login"));
  const crossOrigin = post({ idToken: await tokenFor("staff") });
  crossOrigin.headers.origin = "https://other.invalid";
  await visit("/api/auth/session", 403, crossOrigin);
  const staff = await login("staff");
  const me = await visit("/api/auth/me", 200, { headers: { cookie: staff } });
  assert.equal(JSON.parse(me.text).user.role, "admin");
  const dashboard = await visit("/admin", 200, { headers: { cookie: staff } });
  assert.ok(dashboard.text.includes("Dashboard"));
  await visit("/api/auth/claims", 503, post({}, staff));
  await visit("/api/account/delete", 403, post({ uid: "staff", confirm: "DELETE" }, staff));
  const member = await login("member");
  await visit("/admin", 307, { headers: { cookie: member } });
  await visit("/api/account/delete", 200, post({ uid: "member", confirm: "DELETE" }, member));
  assert.deepEqual(calls.deleted, ["member"]);
  assert.equal(db.get("deletionJobs", "member")?.done, true);
  assert.equal(db.get("roles", "member"), undefined);
  if (withKV) {
    const kv = await mf.getKVNamespace("KEH_CACHE");
    const { keys } = await kv.list({ prefix: "d:" });
    assert.ok(keys.length);
    for (const { name } of keys) {
      const data = await kv.get(name);
      assert.ok(!/mock-bearer|mock-only|BEGIN PRIVATE KEY|example.invalid|Private draft|assertion/.test(data));
      assert.ok(["articles", "events", "categories", "districts", "subcategories", "destinations",
        "destinationGallery", "destinationPhotos"].includes(JSON.parse(data).col));
    }
    console.log("Verified public KV entries:", keys.length);
  }
  assert.deepEqual(calls.blocked, []);
  console.log("Worker rendering, sessions, role gates, disabled chat and fixture deletion passed.");
} finally {
  await mf.dispose();
  await db.close();
}
