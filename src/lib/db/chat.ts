import { FirestoreError } from "./errors.ts";
import { sbCall } from "./supabase.ts";

/** Chat persistence (Supabase). Server only: durable writes use the secret key. Browsers read under RLS and call the bounded typing RPC. */
type Any = Record<string, any>;
export const chatEnabled = () => process.env.KEH_CHAT_ENABLED === "true";
export async function blockChat(uid: string, until: string) {
  await sbCall("POST", "chat_access", {
    body: { uid, blocked_until: until, expires_at: "-infinity" },
    prefer: ["resolution=merge-duplicates"],
  });
}
const pair = (a: string, b: string) => [a, b].sort() as [string, string];
const eq = (k: string, v: string) => new URLSearchParams({ [k]: `eq.${v}` });

export async function getConversation(id: string): Promise<{ id: string; user_a: string; user_b: string } | null> {
  const q = eq("id", id);
  q.set("select", "id,user_a,user_b");
  const rows = (await (await sbCall("GET", "conversations", { query: q })).json()) as Any[];
  return (rows[0] as never) ?? null;
}

/** Idempotent: same pair => same conversation, concurrent calls cannot create duplicates. */
export async function ensureConversation(me: string, other: string): Promise<string> {
  const [a, b] = pair(me, other);
  return (await sbCall("POST", "rpc/chat_open", { body: { p_user_a: a, p_user_b: b } })).json();
}

export async function deliverMessage(
  me: string,
  to: string,
  m: { submission:string; text: string; imagePath?: string; imageMime?: string },
): Promise<string> {
  const [a, b] = pair(me, to);
  const res = await sbCall("POST", "rpc/chat_send", {
    body: {
      p_user_a: a,
      p_user_b: b,
      p_sender: me, p_submission:m.submission,
      p_body: m.text,
      p_image_path: m.imagePath ?? null,
      p_image_mime: m.imageMime ?? null,
    },
  });
  return (await res.json()) as string;
}

export async function markRead(conversationId: string, me: string, latest: string): Promise<void> {
  const ok =
    (await (
      await sbCall("POST", "rpc/chat_mark_read", { body: { p_conv: conversationId, p_user: me, p_last: latest } })
    ).json()) === true;
  if (!ok) throw new FirestoreError(404, "Conversation not found");
}

export async function getMessage(conversationId: string, messageId: string): Promise<Any | null> {
  if (!/^[a-z0-9_-]{1,300}$/i.test(messageId)) return null;
  const q = eq("id", messageId);
  q.set("conversation_id", `eq.${conversationId}`);
  q.set("select", "id,sender_id,image_path,image_mime,legacy_drive_file_id");
  const rows = (await (await sbCall("GET", "messages", { query: q })).json()) as Any[];
  return rows[0] ?? null;
}
