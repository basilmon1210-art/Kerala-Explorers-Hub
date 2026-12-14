import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { limited } from "@/lib/limit";
import { adminDb } from "@/lib/firebase/firestore";
import { badgesForUsers } from "@/lib/badges/lookup";
import { chatEnabled } from "@/lib/db/chat";
import { MAX_TEXT, SUBMISSION, UID_RE, deliver, ensureConversation, recipientError } from "@/lib/chat";
import { getConversation, markRead } from "@/lib/db/chat";

/** Chat writes (text). Photos go through /api/chat/image. Reads happen in the browser (Supabase RLS + Realtime). */
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: NO_STORE });

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return fail("Forbidden", 403);
  const user = await getSessionUser();
  if (!user) return fail("Please sign in.", 401);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request.");
  const me = user.uid;

  if (limited("chat:" + me, 90)) return fail("Slow down and try again.", 429);
  if (!UID_RE.test(me) || (chatEnabled() && body.uid !== me) || (await recipientError(me)))
    return fail("Sign in again.", 403);
  try {
    if (body.op === "profiles") {
      if (!chatEnabled()) return fail("Messaging is offline", 503);
      const ids = body.ids;
      if (!Array.isArray(ids) || ids.length > 50 || ids.some((id) => typeof id !== "string" || !UID_RE.test(id)))
        return fail("Bad request");
      const [people, badges] = await Promise.all([adminDb.getMany("userProfiles", ids), badgesForUsers(ids)]);
      return NextResponse.json(
        people.map(({ id, full_name, username, avatar_url }) => ({
          id,
          full_name,
          username,
          avatar_url,
          verified: badges.get(id)?.find((b) => b.tick) ?? null,
        })),
        { headers: NO_STORE },
      );
    }
    if (body.op === "read") {
      const id = String(body.conversationId ?? "");
      if (!chatEnabled() || !/^[a-zA-Z0-9_-]{1,300}$/.test(id) || typeof body.latest !== "string")
        return fail("Invalid request");
      const conv = await getConversation(id);
      if (!conv || (conv.user_a !== me && conv.user_b !== me)) return fail("Conversation not found.", 404);
      await markRead(id, me, body.latest);
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }

    if (body.op !== "open" && body.op !== "send") return fail("Unknown operation.");
    const to = String(body.to ?? "");
    if (!UID_RE.test(to) || to === me) return fail("Choose someone else to message.");

    const unavailable = await recipientError(to);
    if (unavailable) return fail(unavailable, 404);

    if (body.op === "open" && !chatEnabled()) return fail("Messaging is offline", 503);
    if (body.op === "open") return NextResponse.json({ id: await ensureConversation(me, to) }, { headers: NO_STORE });

    const text = String(body.text ?? "").trim();
    if (!text) return fail("Write a message or attach a photo.");
    if (text.length > MAX_TEXT) return fail(`Messages can be at most ${MAX_TEXT} characters.`);
    if (!chatEnabled()) return fail("Messaging is offline", 503);
    if(typeof body.submission!=="string"||!SUBMISSION.test(body.submission))return fail("Missing message identifier");
    const id = await deliver(me, to, { text, submission:body.submission });
    return NextResponse.json({ id }, { headers: NO_STORE });
  } catch (err) {
    console.error("chat:", err instanceof Error ? err.message : err);
    return fail("Could not complete that. Please try again.", 500);
  }
}
