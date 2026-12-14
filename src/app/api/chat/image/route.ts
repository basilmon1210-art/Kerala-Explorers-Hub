import { NextResponse, type NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { limited } from "@/lib/limit";
import { chatEnabled } from "@/lib/db/chat";
import { MAX_TEXT, SUBMISSION, UID_RE, deliver, recipientError } from "@/lib/chat";
import { getConversation, getMessage } from "@/lib/db/chat";
import { streamMedia, DriveAuthError } from "@/lib/drive/api";
import { extFor, sniffImage } from "@/lib/drive/image";
import { signedUrl, uploadObject } from "@/lib/storage/supabase";

const NO_STORE = { "Cache-Control": "no-store" };
const err = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE });
const MAX_CHAT_PHOTO = 3 * 1024 * 1024; // matches the bucket limit; the browser compresses to well below this

/**
 * POST multipart {file, to, text?} — a photo message. The image goes to the PRIVATE `chat-images` bucket; only the
 * two participants can ever get a (60 s) signed link to it, via GET below.
 */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return err("Forbidden", 403);
  const user = await getSessionUser();
  if (!user) return err("Please sign in.", 401);
  if (!chatEnabled() || !UID_RE.test(user.uid) || (await recipientError(user.uid))) return err("Unavailable", 403);

  if (limited("upload:" + user.uid, 12) || Number(req.headers.get("content-length")) > MAX_CHAT_PHOTO + 16384)
    return err("Upload limit exceeded", 429);
  const form = await req.formData().catch(() => null);
  if (form?.get("uid") !== user.uid) return err("Sign in again", 403);
  const file = form?.get("file");
  const to = String(form?.get("to") ?? "");
  const text = String(form?.get("text") ?? "").trim();
  if (!form || !(file instanceof File) || !UID_RE.test(to) || to === user.uid)
    return err("Choose a photo and a recipient.", 400);
  if (text.length > MAX_TEXT) return err(`Messages can be at most ${MAX_TEXT} characters.`, 400);
  if (file.size === 0) return err("That file is empty.", 400);
  if (file.size > MAX_CHAT_PHOTO) return err("Photos must be 3 MB or smaller.", 413);
  const unavailable = await recipientError(to);
  if (unavailable) return err(unavailable, 404);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniffImage(bytes); // magic bytes, not the client-declared type
  if (!mime) return err("Only JPEG, PNG or WebP photos are allowed.", 415);

  try {
    const submission=String(form.get("submission")??"");
    if(!SUBMISSION.test(submission))return err("Missing message identifier",400);
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
    const path = `${user.uid}/${submission}-${hash}.${extFor(mime)}`;
    await uploadObject("chat-images",path,bytes,mime);
    const id=await deliver(user.uid,to,{submission,text,imagePath:path,imageMime:mime});
    return NextResponse.json({ ok: true, id }, { headers: NO_STORE });
  } catch (e) {
    console.error("[CHAT] image failed:", e instanceof Error ? e.message : e);
    return err("Could not send the photo. Please try again.", 502);
  }
}

/** GET ?c=<conversationId>&m=<messageId> — participants only. Redirects to a 60-second signed URL (never public, never cached shared). */
export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return err("Please sign in.", 401);
  if (!chatEnabled() || !UID_RE.test(user.uid) || (await recipientError(user.uid))) return err("Unavailable", 403);
  const c = req.nextUrl.searchParams.get("c") ?? "";
  const m = req.nextUrl.searchParams.get("m") ?? "";
  if (!/^[A-Za-z0-9_-]{1,300}$/.test(c) || !/^[A-Za-z0-9_-]{1,300}$/.test(m)) return err("Bad request", 400);
  try {
    const conv = await getConversation(c);
    if (!conv || (conv.user_a !== user.uid && conv.user_b !== user.uid)) return err("Not found", 404);
    const msg = await getMessage(c, m);
    if (!msg) return err("Not found", 404);

    if (msg.image_path) {
      const url = await signedUrl("chat-images", msg.image_path, 60);
      return new Response(null, {
        status: 302,
        headers: { Location: url, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
      });
    }
    if (msg.legacy_drive_file_id) {
      // Photos sent before the migration still live in the sender's Google Drive.
      const upstream = await streamMedia(msg.sender_id, msg.legacy_drive_file_id);
      if (!upstream.ok || !upstream.body) return err("Photo unavailable", 410);
      return new Response(upstream.body, {
        headers: {
          "Content-Type": ["image/jpeg", "image/png", "image/webp"].includes(msg.image_mime)
            ? msg.image_mime
            : "application/octet-stream",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
        },
      });
    }
    return err("Not found", 404);
  } catch (e) {
    if (e instanceof DriveAuthError) return err("Photo unavailable", 410);
    return err("Photo unavailable", 502);
  }
}
