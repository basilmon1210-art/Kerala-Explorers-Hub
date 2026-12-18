import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { jwtVerify } from "jose";
import { getAccessToken, projectId } from "../src/lib/firebase/token.ts";
import { hasServiceAccount } from "../src/lib/firebase/runtime.ts";
import { publicDb } from "../src/lib/firebase/firestore.ts";

// Install OpenNext's request context only AFTER imports. Never use a real key or network.
const context = Symbol.for("__cloudflare-context__");
const env: Record<string, unknown> = { FIREBASE_PROJECT_ID: "test" };
Reflect.set(globalThis, context, { env });
test.after(() => Reflect.deleteProperty(globalThis, context));

test("Worker OAuth is private, single-flight, refreshed early and retryable after failure", async (t) => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls++;
    assert.equal(url, "https://oauth2.googleapis.com/token");
    assert.equal(init.method, "POST");
    assert.equal(init.cache, "no-store");
    const assertion = (init.body as URLSearchParams).get("assertion")!;
    await jwtVerify(assertion, publicKey, { issuer: "test@example.invalid", audience: url });
    if (calls === 2) return new Response(null, { status: 503 });
    if (calls === 3) return Response.json({ access_token: "invalid", expires_in: 0 });
    return Response.json({ access_token: "fixture-" + calls, expires_in: 3600 });
  });
  assert.equal(projectId(), "test");
  assert.equal(hasServiceAccount(), false);
  await assert.rejects(getAccessToken(), /not configured/);
  assert.equal(calls, 0);
  env.FIREBASE_CLIENT_EMAIL = "test@example.invalid";
  env.FIREBASE_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString().replace(/\n/g, "\\n");
  assert.equal(hasServiceAccount(), true);
  const burst = () => Promise.all(Array.from({ length: 10 }, () => getAccessToken()));
  assert.deepEqual(await burst(), Array(10).fill("fixture-1"));
  now += 3_479_999;
  assert.equal(await getAccessToken(), "fixture-1");
  assert.equal(calls, 1);
  now++;
  await assert.rejects(burst(), /503/);
  await assert.rejects(getAccessToken(), /Invalid service account token/);
  assert.deepEqual(await burst(), Array(10).fill("fixture-4"));
  assert.equal(calls, 4);
  env.FIREBASE_PROJECT_ID = "other-project";
  assert.equal(await getAccessToken(), "fixture-5");
  delete env.FIREBASE_PRIVATE_KEY;
  await assert.rejects(getAccessToken(), /not configured/);
  env.FIREBASE_PROJECT_ID = "test";
});

test("a stale public entry never masks Next rendering control flow", async (t) => {
  // Exercise just the public cache here, independently of token state.
  const previous = process.env.FIRESTORE_EMULATOR_HOST;
  process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8099";
  t.after(() => {
    if (previous === undefined) delete process.env.FIRESTORE_EMULATOR_HOST;
    else process.env.FIRESTORE_EMULATOR_HOST = previous;
  });
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async () => Response.json([]));
  await publicDb.list("districts");
  now += 121 * 60_000;
  const dynamic = Object.assign(new Error("test signal"), { digest: "DYNAMIC_SERVER_USAGE" });
  t.mock.method(globalThis, "fetch", async () => { throw new Error("wrapped", { cause: dynamic }); });
  await assert.rejects(publicDb.list("districts"), (e) => e === dynamic);
  t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  assert.deepEqual(await publicDb.list("districts"), []);
});
