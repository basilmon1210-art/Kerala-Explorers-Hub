import { unstable_rethrow } from "next/navigation";
import {limited} from "@/lib/limit";
import { NextResponse, type NextRequest } from "next/server";
import { adminDb, FirestoreError } from "@/lib/firebase/firestore";
import { hasServiceAccount } from "@/lib/firebase/runtime";

/** POST /api/views { id } — fire-and-forget destination view counter. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || !hasServiceAccount()) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if(limited("views:"+(req.headers.get("cf-connecting-ip")??"local")+":"+id,3))return NextResponse.json({error:"Try again shortly."},{status:429});
  try {
    await adminDb.increment("destinations", id, "view_count");
  } catch (err) {
    unstable_rethrow(err);
    // Unknown id (precondition failed) or transient error: never surface to visitors.
    if (!(err instanceof FirestoreError)) console.warn("view counter:", err);
  }
  return NextResponse.json({ ok: true });
}
