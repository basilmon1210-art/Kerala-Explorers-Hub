// Only a completed database page advances this cursor. An out-of-order socket
// notification must never skip an earlier row during reconnect.
export type Cursor={id:string;created_at:string};
export async function recover<T extends Cursor>(cursor:Cursor|null, pageSize:number,
 read:(after:Cursor|null)=>Promise<T[]>, active:()=>boolean,
 commit:(rows:T[],cursor:Cursor|null,initial:boolean)=>void) {
 while(active()){
  const rows=await read(cursor);
  if(!active())return;
  const initial=cursor===null;
  const next=initial?rows[0]:rows.at(-1);
  if(cursor&&next?.id===cursor.id)throw Error("Cursor did not advance");
  cursor=next??cursor;
  commit(rows,cursor,initial);
  if(initial||rows.length<pageSize)return;
 }
}
