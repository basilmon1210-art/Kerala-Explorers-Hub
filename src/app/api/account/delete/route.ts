import { getSessionProfile, getSessionUser } from "@/lib/auth";
import { adminDb,  type BatchOp } from "@/lib/firebase/firestore";
import { idt } from "@/lib/firebase/claims";
import { UID_RE } from "@/lib/chat";
import { blockChat, chatEnabled } from "@/lib/db/chat";
import { sbCall, supabaseUrl } from "@/lib/db/supabase";
import { removeObject } from "@/lib/storage/supabase";
import { decryptSecret } from "@/lib/drive/crypto";
import { getConnection, setAnyoneReader, stopChannel, revokeAtGoogle } from "@/lib/drive/api";
import { revalidatePath } from "next/cache";

const reply = (message: string, status: number) =>
  Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } });
const owners: Record<string, string> = {
  comments: "user_id",
  articles: "author_id",
  comment_likes: "user_id",
  reports: "reported_by",
  userBadges: "user_id",
  notifications: "user_id",
  suggestions: "user_id",
  admin_requests: "user_id",
  businesses: "submitted_by",
  favourites: "user_id",
  destinationPhotos: "owner_uid",
  driveMedia: "owner_uid",
};
const queued=()=>reply("Deletion queued. Cleanup will continue automatically.",202);
async function cleanup(uid:string,background=true){
 const snapshot=await adminDb.versioned("deletionJobs",uid);
 if(!snapshot||snapshot.row.done)return reply("No pending deletion.",404);
 const job=snapshot.row;
 const now=Date.now();
 if(job.leaseUntil>now||job.nextAt>now)return queued();
 const role=await adminDb.versioned("roles",uid);
 if(!role||role.row.role!=="user"||role.row.is_super_admin||!role.row.deleting||role.row.status!=="banned"){
   await adminDb.batch([{op:"update",col:"deletionJobs",id:uid,version:snapshot.version,data:{nextAt:now+86400000}}]);
   return reply("Protected account.",403);
 }
 const lease=crypto.randomUUID();
 const leaseUntil=now+300000;
 const write=(version:string,data:Record<string,unknown>):BatchOp=>({op:"update",col:"deletionJobs",id:uid,version,data});
 await adminDb.batch([write(snapshot.version,{lease,leaseUntil})]);
 const owned=async()=>{
  const check=await adminDb.versioned("deletionJobs",uid);
  if(!check||check.row.lease!==lease||Date.now()>=leaseUntil)throw Error("Lost job lease");
  return check.version;
 };
 let stage=Number(job.stage);
 const release=async(failed=false)=>{
   const attempts=failed?Math.min(12,(job.attempts||0)+1):0;
   await adminDb.batch([write(await owned(),{stage,lease:null,leaseUntil:0,attempts,
    nextAt:failed?Date.now()+Math.min(86400000,300000*2**(attempts-1)):0})]);
   return queued();
 };
 try{
  const account=(await idt("accounts:lookup",{localId:[uid]})).users?.[0];
  if(account?.email && account.email.toLowerCase()===process.env.SUPER_ADMIN_EMAIL?.toLowerCase())throw Error("Protected account");
  if(!Number.isInteger(stage)||stage<0||stage>Object.keys(owners).length+2)throw Error("Invalid stage");
  if(stage===0){
    if(job.chat){
     if(job.chat!==supabaseUrl())throw Error("Chat configuration changed");
     await blockChat(uid,"infinity");
     const path=await (await sbCall("POST","rpc/chat_detach",{body:{p_uid:uid}})).json();
     if(path){await removeObject("chat-images",path);return await release();}
     const more=await (await sbCall("POST","rpc/chat_prune",{body:{p_uid:uid}})).json();
     if(more)return await release();
    }
    stage=1;
    if(background)return await release();
  }
  if(stage===1){
    const conn=await getConnection(uid);
    if(conn?.refresh_token_enc){
      for(const col of ["driveMedia","destinationPhotos"]){
       const [photo]=await adminDb.list(col,{where:[["owner_uid","==",uid]],limit:1});
       if(photo){
        if(photo.drive_file_id)await setAnyoneReader(uid,photo.drive_file_id,false);
        await adminDb.delete(col,photo.id);
        return await release();
       }
      }
      if(conn.channel)await stopChannel(uid,conn.channel);
      await revokeAtGoogle(await decryptSecret(conn.refresh_token_enc));
    }
    if(conn)await adminDb.delete("driveConnections",uid);
    stage=2;
    if(background||conn)return await release();
  }
  const collections=Object.entries(owners);
  let budget=background?3:collections.length;
  while(stage<collections.length+2){
   if(!budget--||Date.now()-now>30000)return await release();
   const [col,field]=collections[stage-2];
   const rows=await adminDb.list(col,{where:[[field,"==",uid]],limit:col==="comment_likes"?1:25,
    select:col==="articles"?["status"]:col==="comment_likes"?["comment_id"]:[field]});
   if(!rows.length){stage++;continue;}
   const ops:BatchOp[]=rows.map(row=>{
    if(col==="comments")return {op:"update",col,id:row.id,data:{user_id:null,comment:"[deleted]",edited_at:null}};
    if(col==="articles"&&row.status==="published")return {op:"update",col,id:row.id,data:{author_id:null,featured_image:null,gallery_images:[]}};
    return {op:"delete",col,id:row.id};
   });
   if(col==="comment_likes"){
    const id=rows[0].comment_id;
    const target=await adminDb.versioned("comments",id);
    if(target)ops.push({op:"update",col:"comments",id,version:target.version,data:{likes:Math.max(0,(target.row.likes??0)-1)}});
   }
   await adminDb.batch([...ops,write(await owned(),{stage})]);
   if(background||rows.length>=25||col==="comment_likes")return await release();
   stage++;
  }
  // Frozen Firestore archive only. Never delete a conversation tree.
  const [thread]=await adminDb.list("conversations",{where:[["participants","array-contains",uid]],limit:1});
  if(thread){
   const snapshot=await adminDb.versioned("conversations",thread.id);
   if(!snapshot||!snapshot.row.participants.includes(uid))return await release();
   if(!(await adminDb.eraseArchivedMessages(thread.id,uid))){
    const {participants,members,unread,last_read,last_message}=snapshot.row;
    const omit=(value:Record<string,unknown>)=>Object.fromEntries(Object.entries(value??{}).filter(([key])=>key!==uid));
    await adminDb.batch([{op:"update",col:"conversations",id:thread.id,version:snapshot.version,data:{
     participants:participants.filter((id:string)=>id!==uid),members:omit(members),unread:omit(unread),last_read:omit(last_read),
     last_message:last_message?.sender_id===uid?null:last_message??null,archived_redacted:true}}]);
   }
   return await release();
  }
  const version=await owned();
  await idt("accounts:delete",{localId:uid});
  await adminDb.batch([
   ...["users","userProfiles","roles"].map(col=>({op:"delete" as const,col,id:uid,version:col==="roles"?role.version:undefined})),
   write(version,{done:true,completed_at:new Date().toISOString(),lease:null,leaseUntil:0,chat:null})
  ]);
  revalidatePath("/","layout");
  return reply("Account deleted.",200);
 }catch(error){
  await release(true).catch(()=>{});
  throw error;
 }
}
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const retry = process.env.CRON_SECRET;
  if (retry && retry.length >= 24 && req.headers.get("x-cron-secret") === retry) {
    if(body?.collect===true){
      if(!chatEnabled())return reply("Offline",200);
      const path=await (await sbCall("POST","rpc/chat_collect",{body:{}})).json();
      if(path)await removeObject("chat-images",path);
      return reply("Sweep complete",200);
    }
    let id=body?.resume;
    if(body?.next===true){
      const scan=await adminDb.get("maintenance","deletionScan");
      const pending=await adminDb.list("deletionJobs",{where:[["done","==",false]],orderBy:[["__name__"]],startAfter:scan?.after?[scan.after]:undefined,limit:12});
      id=pending.find(j=>!(j.leaseUntil>Date.now()||j.nextAt>Date.now()))?.id;
      if(scan?.after||pending.length===12)await adminDb.set("maintenance","deletionScan",{after:pending.length===12?(id??pending[11].id):null});
    }
    if (!id && body?.next === true) return reply("No pending jobs.", 200);
    if (typeof id !== "string" || !UID_RE.test(id)) return reply("Invalid job.", 400);
    try {
      return await cleanup(id);
    } catch {
      return reply("Retry pending. Review the job stage.", 503);
    }
  }
  if (req.headers.get("origin") !== new URL(req.url).origin || body?.confirm !== "DELETE")
    return reply("Confirmation required.", 403);
  const session = await getSessionProfile();
  if (!session || session.userId !== body.uid || !UID_RE.test(session.userId)) return reply("Sign in again.", 401);
  const uid = session.userId;
  if (session.profile.role !== "user" || session.profile.is_super_admin)
    return reply("Transfer staff permissions before deletion.", 403);

  const user = await getSessionUser();
  if (!user || !user.authTime || Date.now() / 1000 - user.authTime > 300)
    return reply("Sign out and sign in again before deleting your account.", 401);
  if (chatEnabled() && !supabaseUrl()) return reply("Chat cleanup unavailable.", 503);
  const account = (await idt("accounts:lookup", { localId: [uid] })).users?.[0];
  if (!account || account.disabled || Number(account.validSince) > user.authTime) return reply("Sign in again.", 401);
  const role=await adminDb.versioned("roles",uid);
  if(!role||role.row.role!=="user"||role.row.is_super_admin||role.row.deleting)return reply("Protected account.",403);
  await adminDb.batch([
    {
      op: "create",
      col: "deletionJobs",
      id: uid,
      data: { stage: 0, done: false, chat: supabaseUrl(), created_at: new Date().toISOString() },
    },
    { op: "update", col: "roles", id: uid,version:role.version, data: { status: "banned", deleting: true } },
  ]);
  try {
    return await cleanup(uid,false);
  } catch {
    return reply("Deletion queued. Automatic retry pending.", 202);
  }
}
