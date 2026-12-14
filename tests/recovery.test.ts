import test from "node:test";
import assert from "node:assert/strict";
import {recover,type Cursor} from "../src/lib/chat-recovery.ts";
import maintenance from "../maintenance/worker.mjs";
test("resume 137 messages across token outage and concurrent arrival",async()=>{
 const all=Array.from({length:138},(_,i)=>({id:String(i),created_at:"same"}));
 let cursor:Cursor=all[0],calls=0;
 const seen=new Set(["44"]);
 const run=()=>recover(cursor,30,async after=>{
  calls++;if(calls===2)throw Error("expired");
  if(calls===3)all.push({id:"138",created_at:"same"});
  return all.slice(Number(after!.id)+1,Number(after!.id)+31);
 },()=>true,(rows,next)=>{cursor=next!;rows.forEach(r=>seen.add(r.id))});
 await assert.rejects(run());await run();assert.equal(seen.size,138);assert.equal(calls,6);
});
test("account switch discards in-flight result",async()=>{
 let active=true;await recover(null,30,async()=>{active=false;return []},()=>active,()=>assert.fail());
});
test("scheduled binding routes jobs and sweep and rejects failed HTTP",async()=>{
 for(const m of [5,55]){
 const env={CRON_SECRET:"x".repeat(32),KEH:{fetch:async(url:string,init:RequestInit)=>{
 assert.equal(init.redirect,"manual");assert.equal(JSON.parse(String(init.body))[m===55?"collect":"next"],true);return new Response(null,{status:503})}}};
 await assert.rejects(maintenance.scheduled({scheduledTime:m*60000},env),/503/);
 }
});
