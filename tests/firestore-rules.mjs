import assert from "node:assert/strict";
import { encodeFields } from "../src/lib/firebase/codec.ts";
const root = "http://127.0.0.1:8181/v1/projects/demo-keh/databases/(default)/documents/";
let checks = 0;
for (const [col, data, allowed] of [
  ["districts", {}, true],
  ["categories", { is_active: false }, false],
  ["categories", { is_active: true }, true],
  ["destinations", { status: "published" }, true],
  ["destinations", { status: "draft" }, false],
  ["events", { status: "published" }, true],
  ["events", { status: "hidden" }, false],
  ["destinationPhotos", { status: "approved" }, true],
  ["destinationPhotos", { status: "pending" }, false],
  ["articles", { status: "published" }, true],
  ["articles", { status: "draft" }, false],
  ...[
    "deletionJobs","userProfiles","reports","admin_requests","suggestions","settings",
    "roles",
    "users",
    "driveConnections",
    "driveMedia",
    "userBadges",
    "audit_logs",
    "notifications",
    "conversations",
    "conversations/thread/messages",
  ].map((col) => [col, {}, false]),
]) {
  const url = root + col + "/sample";
  const options = {
    method: "PATCH",
    body: JSON.stringify({ fields: encodeFields(data) }),
    headers: { "Content-Type": "application/json" },
  };
  assert.equal(
    (await fetch(url, { ...options, headers: { ...options.headers, authorization: "Bearer owner" } })).status,
    200,
  );
  assert.equal((await fetch(url)).status, allowed ? 200 : 403, col);
  assert.equal((await fetch(url, options)).status, 403, col);
  checks += 2;
}
for(const col of ["districts","categories","articles","hotels","restaurants","events","destinations","destinationPhotos","subcategories","destinationGallery"]){
 const url=root+col+"/private";
 assert.equal((await fetch(url,{method:"PATCH",headers:{authorization:"Bearer owner"},body:JSON.stringify({fields:encodeFields({status:"published",is_active:true,approval_status:"approved",email:"private",token:"secret"})})})).status,200);
 assert.equal((await fetch(url)).status,403);checks++;
}
console.log(checks, "Firestore emulator read/write checks passed");
process.env.FIRESTORE_EMULATOR_HOST = "127.0.0.1:8181";
process.env.FIREBASE_PROJECT_ID = "demo-keh";
process.env.NEXT_PUBLIC_SUPABASE_URL = "https://unused.invalid";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "deliberately-configured";
const { publicDb, adminDb } = await import("../src/lib/firebase/firestore.ts");
await adminDb.set("articles", "article-a", { status: "published", featured: true, featured_order: 1 });
assert.ok(
  (await publicDb.list("articles", { where: [["status", "==", "published"]] })).some((row) => row.id === "article-a"),
);
await adminDb.update("articles", "article-a", { status: "draft" });
assert.ok(
  !(await publicDb.list("articles", { where: [["status", "==", "published"]] })).some((row) => row.id === "article-a"),
);
await adminDb.set("comments", "comment-a", {
  status: "active",
  parent_comment_id: null,
  article_id: "article-a",
  likes: 1,
  created_at: "2026-01-01",
});
assert.equal(
  (
    await adminDb.list("comments", {
      where: [
        ["status", "==", "active"],
        ["article_id", "==", "article-a"],
        ["parent_comment_id", "==", null],
      ],
      orderBy: [
        ["likes", "desc"],
        ["created_at", "desc"],
      ],
      limit: 1,
    })
  )[0].id,
  "comment-a",
);
await assert.rejects(publicDb.list("articles"), (error) => error.status === 403);
console.log("4 routing, cache, comment query and rule checks passed");
const {execFileSync}=await import("node:child_process");
const {buildSeed}=await import("../scripts/seed-rows.mjs");
const seed=buildSeed()[0];
await adminDb.set(seed.collection,seed.id,{admin_change:"retain"});
const runSeed=(args,env={})=>execFileSync(process.execPath,["scripts/seed-firestore.mjs",...args],{env:{...process.env,...env},encoding:"utf8",stdio:"pipe"});
assert.match(runSeed([]),/"create":180,"skip":1,"modify":0/);
assert.throws(()=>runSeed(["--apply"],{KEH_CONFIRM_SEED:"wrong"}));
assert.throws(()=>runSeed(["--apply","--replace"],{KEH_CONFIRM_SEED:"demo-keh",KEH_REPLACE_SEED:""}));
assert.match(runSeed(["--apply"],{KEH_CONFIRM_SEED:"demo-keh"}),/Committed 180/);
assert.equal((await adminDb.get(seed.collection,seed.id)).admin_change,"retain");
assert.match(runSeed([]),/"create":0,"skip":181/);
console.log("6 seed safety checks passed");
await adminDb.set("deletionJobs","cas-test",{done:false});
const snapshot=await adminDb.versioned("deletionJobs","cas-test");
const race=await Promise.allSettled([1,2].map(n=>adminDb.batch([{op:"update",id:"cas-test",col:"deletionJobs",version:snapshot.version,data:{lease:n}}])));
assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
for(const id of ["a","b"])await adminDb.set("conversations/t/messages",id,{sender_id:id,text:"history"});
assert.equal(await adminDb.eraseArchivedMessages("t","a"),1);
assert.equal((await adminDb.get("conversations/t/messages","b")).text,"history");
console.log("3 lease and archived message checks passed");
