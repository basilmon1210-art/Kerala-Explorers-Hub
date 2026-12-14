import test from "node:test";
import assert from "node:assert/strict";
import { convert, difference, empty } from "../../scripts/chat-rows.mjs";
import { encodeFields } from "../../src/lib/firebase/codec.ts";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const ts = "2026-12-14T01:02:03.123456Z";
const c = { id: "old_thread", participants: ["z", "a"], created_at: ts, unread: { a: 1, z: 0 }, last_read: { z: ts } };
const m = {
  id: "legacy_1",
  sender_id: "z",
  text: "x".repeat(2050),
  created_at: ts,
  image_file_id: "oldDrive",
  image_mime: "image/jpeg",
};
test("Import retains text, IDs, receipts, microseconds and legacy attachment references", () => {
  const out = convert(c, [m]);
  assert.equal(out.messages[0].id, m.id);
  assert.equal(out.messages[0].body, m.text);
  assert.equal(out.messages[0].created_at, ts);
  assert.equal(out.messages[0].legacy_drive_file_id, m.image_file_id);
  assert.equal(out.conversation_members.find((row) => row.user_id === "a").unread, 1);
  assert.equal(out.conversation_members.find((row) => row.user_id === "z").last_read_at, ts);
  assert.throws(() => convert(c, [{ ...m, sender_id: "other" }]));
  assert.throws(() => convert(c, [{ ...m, attachment_url: "external" }]));
  assert.throws(() => difference("messages", out.messages, [{ ...out.messages[0], body: "truncated" }]));
});
test("Migration CLI uses nested Firestore REST reads, never writes the source, retries and refuses drift", async (t) => {
  const db = empty();
  let writes = 0,
    blank = true;
  const doc = ({ id, ...fields }) => ({ name: "documents/" + id, fields: encodeFields(fields) });
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const send = (v) => res.end(JSON.stringify(v));
    if (url.pathname.startsWith("/v1/")) {
      assert.equal(req.method, "GET");
      if (url.pathname.endsWith("/documents/conversations")) return send({ documents: blank ? [] : [doc(c)] });
      assert.ok(url.pathname.endsWith("/documents/conversations/old_thread/messages"));
      return send({ documents: [doc(m)] });
    }
    const tab = url.pathname.split("/").at(-1);
    if (req.method === "GET") return send(db[tab].slice(Number(url.searchParams.get("offset"))));
    assert.equal(req.method, "POST");
    let body = "";
    for await (const chunk of req) body += chunk;
    db[tab].push(...JSON.parse(body));
    writes++;
    send({});
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const host = "127.0.0.1:" + server.address().port;
  const run = (arg) =>
    promisify(execFile)(process.execPath, ["scripts/migrate-chat.mjs", arg], {
      env: {
        ...process.env,
        FIREBASE_PROJECT_ID: "demo-keh",
        FIRESTORE_EMULATOR_HOST: host,
        SUPABASE_URL: "http://" + host,
        SUPABASE_SECRET_KEY: "fixture",
        KEH_CHAT_ENABLED: "false",
        KEH_CONFIRM_IMPORT: "demo-keh",
      },
    });
  await run("--apply");
  assert.equal(writes, 0);
  blank = false;
  await run("--dry-run");
  assert.equal(writes, 0);
  await run("--apply");
  await run("--verify");
  await run("--apply");
  assert.equal(writes, 3);
  db.messages[0].body = "changed";
  await assert.rejects(run("--apply"));
  assert.equal(writes, 3);
});
