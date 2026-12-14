// Read-only smoke test. Give each account a valid chat lease on a private staging Worker first.
import assert from "node:assert/strict";
const {
  NEXT_PUBLIC_SUPABASE_URL: base,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: apikey,
  KEH_TEST_CONVERSATION: cid,
  KEH_TEST_MEMBER: member,
  KEH_TEST_OUTSIDER: other,
} = process.env;
assert.ok(
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base) && apikey && member && other && member !== other && cid,
  "Missing staging test configuration",
);
async function read(token, table, fields, filter) {
  const res = await fetch(
    base + "/rest/v1/" + table + "?" + new URLSearchParams({ select: fields, ...filter, limit: "3" }),
    { headers: { apikey, ...(token ? { Authorization: "Bearer " + token } : {}) }, cache: "no-store" },
  );
  if (!token && [401, 403].includes(res.status)) return [];
  assert.ok(res.ok, "Query failed on " + table + " (" + res.status + ")");
  return res.json();
}
for (const token of [member, other]) {
  const resp = await fetch(base + "/rest/v1/rpc/chat_uid", {
    method: "POST",
    headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: "{}",
  });
  assert.ok(resp.ok && (await resp.json()), "Session missing, expired or blocked");
}
for (const [table, col, required] of [
  ["conversations", "id", 1],
  ["conversation_members", "conversation_id", 2],
  ["messages", "conversation_id", 1],
]) {
  const args = [table, col, { [col]: "eq." + cid }];
  assert.ok((await read(member, ...args)).length >= required, "Incomplete fixture: " + table);
  for (const token of [other, null]) assert.equal((await read(token, ...args)).length, 0, "Access violation: " + table);
}
console.log("Participant, unrelated signed-in user and anonymous read matrix passed.");
