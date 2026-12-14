import { limited } from "@/lib/limit";
import { UID_RE, recipientError } from "@/lib/chat";
import { chatEnabled } from "@/lib/db/chat";
import { sbCall } from "@/lib/db/supabase";
import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { ensureRoleClaim } from "@/lib/firebase/claims";

const NO_STORE = { "Cache-Control": "no-store" };

/** POST — ensures the signed-in user's Firebase token can be accepted by Supabase (adds role=authenticated). Idempotent. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin)
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401, headers: NO_STORE });
  if (!chatEnabled()) return NextResponse.json({ error: "Messaging is offline" }, { status: 503 });
  if (req.headers.get("x-keh-uid") !== user.uid || !UID_RE.test(user.uid) || (await recipientError(user.uid)))
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  if (limited("claims:" + user.uid, 12)) return new Response(null, { status: 429 });
  try {
    const updated = await ensureRoleClaim(user.uid, user.authTime);
    const expires = Math.min(Date.now() + 900000, user.expiresAt * 1000);
    const granted = await (
      await sbCall("POST", "rpc/chat_lease", { body: { p_uid: user.uid, p_exp: new Date(expires).toISOString() } })
    ).json();
    if (!granted) return new Response(null, { status: 403 });
    return NextResponse.json({ ok: true, updated, expires }, { headers: NO_STORE });
  } catch (err) {
    console.error("[AUTH] role claim failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not prepare your account for messaging." }, { status: 502, headers: NO_STORE });
  }
}
