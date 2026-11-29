import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { contributorError } from "@/lib/auth/guards";
import { effectiveStatus } from "@/lib/auth/policy";
import { firebasePublicConfig } from "@/lib/firebase/config";
import { adminDb, FirestoreError } from "@/lib/firebase/firestore";

/**
 * Chat writes. Reads happen in the browser (real-time listeners) and are limited to the two
 * participants by Security Rules (docs/CHAT_AND_UPLOADS.md); clients can NEVER write chat data
 * directly, so ownership, suspension, length limits and image origin are all enforced here.
 *
 *   conversations/{a_b}            participants, members{uid:{name,avatar}}, last_message,
 *                                  unread{uid:n}, last_read{uid:iso}, created_at, updated_at
 *   conversations/{a_b}/messages   sender_id, text, image_url, created_at
 */
const UID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_TEXT = 2000;
const NO_STORE = { "Cache-Control": "no-store" };

const convId = (a: string, b: string) => [a, b].sort().join("_");
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: NO_STORE });

async function member(uid: string) {
  const p = await adminDb.get<Record<string, any>>("userProfiles", uid);
  return { name: String(p?.full_name || p?.username || "Community member").slice(0, 80), avatar: (p?.avatar_url as string) ?? null };
}

async function ensureConversation(me: string, other: string) {
  const id = convId(me, other);
  const existing = await adminDb.get<Record<string, any>>("conversations", id);
  if (existing) return { id, conv: existing };
  const now = new Date().toISOString();
  const [mine, theirs] = await Promise.all([member(me), member(other)]);
  const conv = {
    participants: [me, other].sort(),
    members: { [me]: mine, [other]: theirs },
    last_message: null,
    unread: { [me]: 0, [other]: 0 },
    last_read: {},
    created_at: now,
    updated_at: now,
  };
  try {
    await adminDb.create("conversations", conv, id);
  } catch (err) {
    if (!(err instanceof FirestoreError && err.status === 409)) throw err; // lost a creation race: fine
  }
  return { id, conv: (await adminDb.get<Record<string, any>>("conversations", id)) ?? { ...conv, id } };
}

/** The other person must exist and be in good standing. */
async function recipientError(uid: string): Promise<string | null> {
  const role = await adminDb.get<Record<string, any>>("roles", uid);
  if (!role || effectiveStatus(role) !== "active") return "This account is no longer available for messages.";
  return null;
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return fail("Please sign in.", 401);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return fail("Invalid request.");
  const me = user.uid;

  try {
    if (body.op === "read") {
      const id = String(body.conversationId ?? "");
      const conv = await adminDb.get<Record<string, any>>("conversations", id);
      if (!conv || !conv.participants?.includes(me)) return fail("Conversation not found.", 404);
      await adminDb.update("conversations", id, {
        unread: { ...(conv.unread ?? {}), [me]: 0 },
        last_read: { ...(conv.last_read ?? {}), [me]: new Date().toISOString() },
      });
      return NextResponse.json({ ok: true }, { headers: NO_STORE });
    }

    if (body.op !== "open" && body.op !== "send") return fail("Unknown operation.");
    const to = String(body.to ?? "");
    if (!UID_RE.test(to) || to === me) return fail("Choose someone else to message.");
    const blocked = await contributorError(me);
    if (blocked) return fail(blocked, 403);
    const unavailable = await recipientError(to);
    if (unavailable) return fail(unavailable, 404);

    const { id, conv } = await ensureConversation(me, to);
    if (body.op === "open") return NextResponse.json({ id }, { headers: NO_STORE });

    const text = String(body.text ?? "").trim();
    const imageUrl = body.imageUrl ? String(body.imageUrl) : null;
    if (!text && !imageUrl) return fail("Write a message or attach a photo.");
    if (text.length > MAX_TEXT) return fail(`Messages can be at most ${MAX_TEXT} characters.`);
    if (imageUrl) {
      // Only files this user uploaded into THIS conversation's Storage folder are accepted.
      const prefix = `https://firebasestorage.googleapis.com/v0/b/${firebasePublicConfig.storageBucket}/o/chat-images%2F${id}%2F${me}%2F`;
      if (!firebasePublicConfig.storageBucket || !imageUrl.startsWith(prefix) || imageUrl.length > 1500) return fail("Invalid image.");
    }

    const now = new Date().toISOString();
    const [mine, theirs] = await Promise.all([member(me), member(to)]);
    await adminDb.create(`conversations/${id}/messages`, { sender_id: me, text, image_url: imageUrl, created_at: now });
    await adminDb.update("conversations", id, {
      members: { ...(conv.members ?? {}), [me]: mine, [to]: theirs },
      last_message: { text: text.slice(0, 120), sender_id: me, has_image: Boolean(imageUrl), at: now },
      unread: { ...(conv.unread ?? {}), [to]: Number(conv.unread?.[to] ?? 0) + 1, [me]: 0 },
      last_read: { ...(conv.last_read ?? {}), [me]: now },
      updated_at: now,
    });
    return NextResponse.json({ id }, { headers: NO_STORE });
  } catch (err) {
    console.error("chat:", err instanceof Error ? err.message : err);
    return fail("Could not complete that. Please try again.", 500);
  }
}
