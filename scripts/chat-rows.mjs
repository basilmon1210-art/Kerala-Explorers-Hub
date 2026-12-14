import { isDeepStrictEqual } from "node:util";
export const tables = {
  conversations: "id",
  conversation_members: "conversation_id,user_id",
  messages: "conversation_id,id",
};
export function empty() {
  return { conversations: [], conversation_members: [], messages: [] };
}
function stamp(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(value) ||
    !Number.isFinite(Date.parse(value))
  )
    throw Error("Missing or invalid timestamp");
  return new Date(value).toISOString().slice(0, 19) + "." + (value.match(/\.(\d+)/)?.[1] ?? "").padEnd(6, "0") + "Z";
}
const valid = (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,300}$/.test(id);
export function convert(c, messages) {
  if (!valid(c.id) || !Array.isArray(c.participants) || c.participants.length !== 2) throw Error("Unsupported conversation");
  const [user_a, user_b] = [...c.participants].sort();
  if (user_a === user_b || ![user_a, user_b].every((u) => valid(u) && u.length <= 128)) throw Error("Invalid participants");
  const out = empty();
  for (const field of Object.keys(c)) {
    if (/read|receipt/i.test(field) && !["unread", "last_read"].includes(field))
      throw Error("Unmapped receipt field " + field);
  }
  for (const m of messages) {
    if (!valid(m.id) || !c.participants.includes(m.sender_id)) throw Error("Invalid message ID or sender");
    if (
      Object.keys(m).some(
        (k) => /image|attach|file|read|receipt|media/i.test(k) && !["image_file_id", "image_mime", "has_image"].includes(k),
      )
    )
      throw Error("Unmapped message attachment or receipt");
    if (
      (m.has_image && !m.image_file_id) ||
      (m.image_file_id && !valid(m.image_file_id)) ||
      typeof (m.text ?? "") !== "string" ||
      (!m.text && !m.image_file_id)
    )
      throw Error("Unsupported message");
    out.messages.push({
      conversation_id: c.id,
      id: m.id,
      sender_id: m.sender_id,
      body: m.text ?? "",
      image_path: null,
      image_mime: m.image_mime ?? null,
      legacy_drive_file_id: m.image_file_id ?? null,
      created_at: stamp(m.created_at),
    });
  }
  out.messages.sort((a, b) => a.created_at.localeCompare(b.created_at));
  const created_at = stamp(c.created_at ?? out.messages[0]?.created_at ?? c.updated_at);
  const updated_at = stamp(c.updated_at ?? out.messages.at(-1)?.created_at ?? created_at);
  out.conversations.push({ id: c.id, user_a, user_b, created_at, updated_at, last_message: c.last_message ?? null });
  for (const map of [c.unread, c.last_read]) {
    if (map != null && (typeof map !== "object" || Object.keys(map).some((u) => !c.participants.includes(u))))
      throw Error("Invalid read status");
  }
  for (const user_id of c.participants) {
    const last_read_at = c.last_read?.[user_id] == null ? null : stamp(c.last_read[user_id]);
    const unread =
      c.unread?.[user_id] ??
      (last_read_at ? out.messages.filter((m) => m.sender_id !== user_id && m.created_at > last_read_at).length : 0);
    if (!Number.isSafeInteger(unread) || unread < 0) throw Error("Invalid unread count");
    out.conversation_members.push({ conversation_id: c.id, user_id, unread, last_read_at });
  }
  return out;
}
export function difference(table, expected, actual) {
  const key = (r) => JSON.stringify(tables[table].split(",").map((f) => r[f]));
  const missing = new Map(expected.map((r) => [key(r), r]));
  if (missing.size !== expected.length) throw Error("Duplicate source key in " + table);
  for (const r of actual) {
    const copy = { ...r };
    for (const f of ["created_at", "updated_at", "last_read_at"]) if (copy[f]) copy[f] = stamp(copy[f]);
    if (!isDeepStrictEqual(missing.get(key(r)), copy))
      throw Error("Unrelated, duplicate or conflicting target row in " + table);
    missing.delete(key(r));
  }
  return [...missing.values()];
}
