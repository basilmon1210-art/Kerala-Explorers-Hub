import { decodeDocument } from "../src/lib/firebase/codec.ts";
import { getAccessToken, projectId } from "../src/lib/firebase/token.ts";
import { sbCall } from "../src/lib/db/supabase.ts";
import { convert, difference, empty, tables } from "./chat-rows.mjs";
const mode = process.argv[2] ?? "--dry-run";
if (!["--dry-run", "--apply", "--verify"].includes(mode) || !projectId() || process.env.KEH_CHAT_ENABLED === "true")
  throw Error("Set the source project and keep chat offline during migration");
if (mode === "--apply" && process.env.KEH_CONFIRM_IMPORT !== projectId())
  throw Error("Confirm the source project in KEH_CONFIRM_IMPORT");
async function* list(path) {
  let token = "";
  do {
    const host = process.env.FIRESTORE_EMULATOR_HOST;
    const base = host ? "http://" + host : "https://firestore.googleapis.com";
    const params = new URLSearchParams({ pageSize: "200", showMissing: "true" });
    if (token) params.set("pageToken", token);
    const res = await fetch(base + "/v1/projects/" + projectId() + "/databases/(default)/documents/" + path + "?" + params, {
      headers: { Authorization: "Bearer " + (host ? "owner" : await getAccessToken()) },
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw Error("Source read failed " + res.status);
    const page = await res.json();
    for (const doc of page.documents ?? []) yield decodeDocument(doc);
    token = page.nextPageToken;
  } while (token);
}
async function target(table) {
  const rows = [];
  for (;;) {
    const query = new URLSearchParams({ order: tables[table], offset: String(rows.length), limit: "500" });
    const page = await (await sbCall("GET", table, { query })).json();
    if (!page.length) return rows;
    rows.push(...page);
  }
}
const source = empty(),
  pairs = new Set();
for await (const c of list("conversations")) {
  if (!/^[A-Za-z0-9_-]{1,300}$/.test(c.id)) throw Error("Unsupported conversation ID");
  const converted = convert(c, await Array.fromAsync(list("conversations/" + c.id + "/messages")));
  const pair = JSON.stringify([...c.participants].sort());
  if (pairs.has(pair)) throw Error("Duplicate conversation for same pair. Review before importing.");
  pairs.add(pair);
  for (const t in tables) for (const row of converted[t]) source[t].push(row);
}
for (const t in tables) console.log(t, source[t].length);
if (!source.conversations.length) console.log("No source chats. Nothing to import.");
if (mode !== "--dry-run") {
  const delta = empty();
  for (const t in tables) delta[t] = difference(t, source[t], await target(t));
  for (const t in tables) {
    if (mode === "--apply") {
      for (let i = 0; i < delta[t].length; i += 100)
        await sbCall("POST", t, { body: delta[t].slice(i, i + 100), prefer: ["return=minimal"] });
      delta[t] = difference(t, source[t], await target(t));
    }
    if (delta[t].length) throw Error("Missing rows in " + t);
  }
  console.log("All mapped rows match. Check RLS with real Firebase identities before cutover.");
}
