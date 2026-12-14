import { effectiveStatus } from "@/lib/auth/policy";
import { adminDb } from "@/lib/firebase/firestore";
import { deliverMessage, ensureConversation } from "@/lib/db/chat";

/**
 * Chat server logic (shared by /api/chat and /api/chat/image). Storage: Supabase (docs/CHAT-MIGRATION.md).
 * Durable writes happen here with the secret key; browsers can only read their own conversations (Row Level Security) and
 * listen to them through Supabase Realtime.
 *
 *   conversations(id text, user_a, user_b, last_message, updated_at)
 *   conversation_members(conversation_id, user_id, unread, last_read_at)
 *   messages(id text, conversation_id, sender_id, body, image_path | legacy_drive_file_id, created_at)
 *   photos: private `chat-images` bucket, served to the two participants through short-lived signed URLs (/api/chat/image).
 */
export const UID_RE = /^[A-Za-z0-9_-]{1,128}$/;
export const SUBMISSION=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const MAX_TEXT = 2000;
export { ensureConversation };

/** The other person must exist and be in good standing. */
export async function recipientError(uid: string): Promise<string | null> {
  const role = await adminDb.get<Record<string, any>>("roles", uid);
  if (
    !role ||
    role.deleting ||
    !["active", "suspended"].includes(role.status) ||
    effectiveStatus(role as never) !== "active"
  )
    return "This account is no longer available for messages.";
  return null;
}

export const deliver = (me: string, to: string, m: { submission:string; text: string; imagePath?: string; imageMime?: string }) =>
  deliverMessage(me, to, m);
