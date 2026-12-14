// Narrow PostgREST fixture. Only the Worker-facing chat contract is emulated.
// The actual SQL, including constraints and role grants, runs in PostgreSQL.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
export async function startChat() {
  const db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
 create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,created_at timestamptz default now());create publication supabase_realtime;`);
  for (const f of ["202612140001_chat", "202612140002_account_cleanup","202612140003_delivery"])
    await db.exec(readFileSync("supabase/migrations/" + f + ".sql", "utf8"));
  await db.exec("set role service_role");
  const server = createServer(async (req, res) => {
    const { pathname, searchParams: q } = new URL(req.url, "http://localhost");
    if (req.headers.apikey !== "fixture-secret") {
      res.writeHead(403);
      res.end();
      return;
    }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const b = JSON.parse(raw || "{}");
    const send = (x) => res.end(JSON.stringify(x));
    const rpc = async (name, fields) => {
      const result = await db.query(
        "select " + name + "(" + fields.map((_, i) => "$" + (i + 1)).join(",") + ") as result",
        fields.map((f) => b[f]),
      );
      send(result.rows[0].result);
    };
    try {
      switch (pathname) {
        case "/rest/v1/rpc/chat_lease":
          return await rpc("chat_lease", ["p_uid", "p_exp"]);
        case "/rest/v1/rpc/chat_forget":
          return await rpc("chat_forget", ["p_uid"]);
        case "/rest/v1/messages":
          return send(
            (
              await db.query("select image_path from messages where sender_id=$1 and image_path is not null", [
                q.get("sender_id").slice(3),
              ])
            ).rows,
          );
        case "/rest/v1/rpc/chat_open":
          return await rpc("chat_open", ["p_user_a", "p_user_b"]);
        case "/rest/v1/rpc/chat_prune":return await rpc("chat_prune",["p_uid"]);
        case "/rest/v1/rpc/chat_detach":return await rpc("chat_detach",["p_uid"]);
        case "/rest/v1/rpc/chat_send":return await rpc("chat_send",["p_user_a","p_user_b","p_sender","p_body","p_image_path","p_image_mime","p_submission"]);
        case "/rest/v1/rpc/chat_deliver":
          return await rpc("chat_deliver", ["p_user_a", "p_user_b", "p_sender", "p_body", "p_image_path", "p_image_mime"]);
        case "/rest/v1/rpc/chat_mark_read":
          return await rpc("chat_mark_read", ["p_conv", "p_user", "p_last"]);
        case "/rest/v1/conversations":
          return send((await db.query("select * from conversations where id=$1", [q.get("id").slice(3)])).rows);
        case "/rest/v1/chat_access":
          await db.query(
            "insert into chat_access(uid,blocked_until) values($1,$2) on conflict(uid) do update set blocked_until=excluded.blocked_until",
            [b.uid, b.blocked_until],
          );
          return send({});
        default:
          res.writeHead(404);
          return send({});
      }
    } catch {
      res.writeHead(400);
      send({ message: "Invalid chat request" });
    }
  });
  await new Promise((r) => server.listen(8097, "127.0.0.1", r));
  return {
    db,
    close: async () => {
      server.close();
      await db.close();
    },
  };
}
