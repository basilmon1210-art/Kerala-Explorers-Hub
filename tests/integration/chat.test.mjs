import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
test("Messaging SQL, PostgreSQL grants, RLS, receipts and identity", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const run = (s) => db.exec(s);
  const one = async (s) => Object.values((await db.query(s)).rows[0])[0];
  await run(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create function auth.jwt() returns jsonb language sql as $$select current_setting('test.jwt',true)::jsonb$$;
 create schema storage; create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text); alter table storage.objects enable row level security;
 grant usage on schema storage to authenticated; grant select on storage.objects to authenticated;
 create policy simulate_broad_access on storage.objects for select using(true);
 insert into storage.objects values('chat-images');
 create publication supabase_realtime;`);
  await run(readFileSync("supabase/migrations/202612140001_chat.sql", "utf8"));
  await run(readFileSync("supabase/migrations/202612140002_account_cleanup.sql", "utf8"));
  const login = async (uid, extra = {}) => {
    const jwt = {
      sub: uid,
      aud: "kerala-explorers-hub",
      iss: "https://securetoken.google.com/kerala-explorers-hub",
      role: "authenticated",
      exp: 4102444800,
      ...extra,
    };
    await run("reset role; set role authenticated; set test.jwt='" + JSON.stringify(jwt) + "'");
  };
  await run(
    "set role service_role; select chat_lease('a',now()+interval '10 minutes'),chat_lease('c',now()+interval '10 minutes')",
  );
  const cid = await one("select chat_deliver('a','b','a','hello',null,null)");
  assert.equal(await one("select chat_open('a','b')"), cid);
  assert.equal(await one("select unread from conversation_members where user_id='b'"), 1);
  assert.equal(await one("select chat_mark_read('" + cid + "','b','wrong')"), false);
  assert.equal(await one("select chat_mark_read('" + cid + "','b',(select id from messages))"), true);
  assert.equal(await one("select unread from conversation_members where user_id='b'"), 0);
  await assert.rejects(run("insert into conversation_members(conversation_id,user_id) values('" + cid + "','c')"));
  await login("a");
  assert.equal(await one("select body from messages"), "hello");
  assert.equal(await one("select count(*)::int from storage.objects"), 0);
  await run("select chat_type('" + cid + "')");
  await assert.rejects(run("select chat_open('a','c')"));
  await assert.rejects(run("update conversation_members set unread=0"));
  await assert.rejects(run("delete from messages"));
  await login("c");
  await assert.rejects(run("select chat_type('" + cid + "')"));
  for (const tab of ["messages", "conversations", "conversation_members", "chat_typing"])
    assert.equal(await one("select count(*)::int from " + tab), 0);
  for (const extra of [{ aud: "wrong" }, { iss: "wrong" }, { exp: 1 }, { role: "anon" }]) {
    await login("a", extra);
    assert.equal(await one("select count(*)::int from messages"), 0);
  }
  await run("reset role;update chat_access set blocked_until='infinity' where uid='a'");
  assert.equal(await one("select chat_lease('a',now())"), false);
  await login("a");
  assert.equal(await one("select count(*)::int from messages"), 0);
  await assert.rejects(run("select chat_forget('a')"));
  await run("reset role; set role service_role;select chat_forget('a');select chat_forget('a')");
  assert.equal(await one("select count(*)::int from messages"), 0);
  await run("reset role; set role anon");
  await assert.rejects(run("select * from messages"));
});
