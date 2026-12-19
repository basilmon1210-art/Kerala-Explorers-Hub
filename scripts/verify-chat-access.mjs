// Read-only. Use separate, controlled staging accounts with fresh Firebase ID tokens.
// --release additionally checks the second participant and the Worker's signed photo route.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const release = process.argv.includes("--release");
const {
  NEXT_PUBLIC_SUPABASE_URL: base,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: apikey,
  KEH_TEST_CONVERSATION: cid,
  KEH_TEST_MEMBER: member,
  KEH_TEST_PEER: peer,
  KEH_TEST_OUTSIDER: other,
  KEH_TEST_WORKER: worker,
  KEH_TEST_IMAGE_MESSAGE: image,
  KEH_TEST_MEMBER_SESSION: sessionA,
  KEH_TEST_PEER_SESSION: sessionB,
  KEH_TEST_OUTSIDER_SESSION: sessionC,
} = process.env;
const id = (s) => typeof s === "string" && /^[a-zA-Z0-9_-]{1,300}$/.test(s);
const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
assert.ok(
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base) && apikey && member && other && member !== other && id(cid),
  "Missing staging test configuration",
);
if (release) {
  assert.ok(base === config.vars.NEXT_PUBLIC_SUPABASE_URL, "Use the intended Supabase project");
  assert.ok(
    peer && worker && /^https:\/\/[a-z0-9.-]+$/.test(worker) && worker !== config.vars.SITE_URL && id(image),
    "A separate private Worker, participant B and a photo message are required",
  );
  assert.ok(
    [sessionA, sessionB, sessionC].every((s) => s && /^[a-zA-Z0-9._-]+$/.test(s)),
    "Missing staging session cookies",
  );
}
const users = release ? [member, peer] : [member];
const request = (url, init) =>
  fetch(url, { ...init, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(8000) });
async function read(token, table, fields, filter) {
  const res = await request(
    base + "/rest/v1/" + table + "?" + new URLSearchParams({ select: fields, ...filter, limit: "3" }),
    { headers: { apikey, ...(token ? { Authorization: "Bearer " + token } : {}) } },
  );
  if (!token && [401, 403].includes(res.status)) return [];
  assert.ok(res.ok, "Query failed on " + table + " (" + res.status + ")");
  return res.json();
}
const identities = new Set();
for (const token of [...users, other]) {
  const resp = await request(base + "/rest/v1/rpc/chat_uid", {
    method: "POST",
    headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: "{}",
  });
  const uid = resp.ok && (await resp.json());
  assert.ok(id(uid) && !identities.has(uid), "Missing, repeated, expired or blocked identity");
  identities.add(uid);
}
for (const [table, col, required] of [
  ["conversations", "id", 1],
  ["conversation_members", "conversation_id", 2],
  ["messages", "conversation_id", 1],
]) {
  const args = [table, col, { [col]: "eq." + cid }];
  for (const token of users) assert.ok((await read(token, ...args)).length >= required, "Incomplete fixture: " + table);
  for (const token of [other, null]) assert.equal((await read(token, ...args)).length, 0, "Access violation: " + table);
}
if (release) {
  const identitiesInOrder = [...identities];
  for (const [i, cookie] of [sessionA, sessionB, sessionC, null].entries()) {
    const headers = cookie ? { cookie: "__keh_session=" + cookie } : {};
    if (cookie) {
      const who = await request(worker + "/api/auth/me", { headers });
      const user = who.ok && (await who.json()).user;
      assert.ok(user?.id === identitiesInOrder[i], "Test session does not match Supabase identity");
    }
    const res = await request(worker + "/api/chat/image?" + new URLSearchParams({ c: cid, m: image }), { headers });
    if (i > 1) {
      assert.equal(res.status, cookie ? 404 : 401, "Photo access control failed");
      assert.ok(!res.headers.has("location"));
      continue;
    }
    const location = res.headers.get("location");
    assert.ok(
      res.status === 302 &&
        location?.startsWith(base + "/storage/v1/object/sign/chat-images/") &&
        /no-store/.test(res.headers.get("cache-control") || ""),
      "Missing private attachment redirect",
    );
    const signed = await request(location, { headers: { Range: "bytes=0-15" } });
    assert.ok(
      signed.ok && /^image\/(jpeg|webp|png)/.test(signed.headers.get("content-type") || ""),
      "Signed photo did not resolve",
    );
    await signed.body?.cancel();
    const publicUrl = new URL(location);
    publicUrl.search = "";
    publicUrl.pathname = publicUrl.pathname.replace("/sign/", "/public/");
    const anon = await request(publicUrl, {});
    await anon.body?.cancel();
    assert.ok([400, 401, 403, 404].includes(anon.status), "Attachment public or access check inconclusive");
  }
}
console.log(
  release
    ? "Both participants, unrelated user, anonymous reads and private attachment checks passed."
    : "Participant, unrelated signed-in user and anonymous read matrix passed.",
);
