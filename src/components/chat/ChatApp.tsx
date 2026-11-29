"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { getClientAuth } from "@/lib/firebase/client";
import { loadClientFirestore } from "@/lib/firebase/clientFirestore";
import { uploadChatImage } from "@/services/imageService";

interface Conv {
  id: string;
  participants: string[];
  members?: Record<string, { name?: string; avatar?: string | null }>;
  last_message?: { text: string; sender_id: string; has_image: boolean; at: string } | null;
  unread?: Record<string, number>;
  last_read?: Record<string, string>;
  updated_at?: string;
}
interface Msg {
  id: string;
  sender_id: string;
  text: string;
  image_url: string | null;
  created_at: string;
  snap?: unknown;
}

const PAGE = 30;
const MAX_IMG = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const time = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-IN", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }) : "");

async function api(body: Record<string, unknown>): Promise<{ id?: string; error?: string }> {
  try {
    const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return (await res.json()) as { id?: string; error?: string };
  } catch {
    return { error: "Network problem. Please try again." };
  }
}

function Avatar({ name, src }: { name: string; src?: string | null }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
  ) : (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-kerala-green/15 text-sm font-semibold text-kerala-green">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export default function ChatApp({ uid, startWith }: { uid: string; startWith?: string }) {
  const [ready, setReady] = useState<"loading" | "signed-in" | "signed-out">("loading");
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  // The browser SDK needs its own Firebase sign-in (the server session cookie is separate).
  useEffect(() => onAuthStateChanged(getClientAuth(), (u) => setReady(u && u.uid === uid ? "signed-in" : "signed-out")), [uid]);

  // Conversation list (real-time).
  useEffect(() => {
    if (ready !== "signed-in") return;
    let off = () => {};
    let dead = false;
    loadClientFirestore()
      .then(({ fs, db }) => {
        if (dead) return;
        const q = fs.query(fs.collection(db, "conversations"), fs.where("participants", "array-contains", uid), fs.limit(50));
        off = fs.onSnapshot(
          q,
          (snap) => {
            const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Conv, "id">) }));
            rows.sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
            setConvs(rows);
            setError(null);
          },
          () => setError("Could not load your conversations. Please refresh."),
        );
      })
      .catch(() => setError("Could not load your conversations. Please refresh."));
    return () => {
      dead = true;
      off();
    };
  }, [ready, uid]);

  // /messages?to=<uid> opens (or creates) the conversation with that person.
  useEffect(() => {
    if (ready !== "signed-in" || !startWith) return;
    void api({ op: "open", to: startWith }).then((r) => (r.id ? setSelected(r.id) : setError(r.error ?? "Could not open the conversation.")));
  }, [ready, startWith]);

  const current = convs?.find((c) => c.id === selected) ?? null;

  if (ready === "loading") return <p className="py-16 text-center text-sm text-ink-soft">Loading…</p>;
  if (ready === "signed-out")
    return (
      <p className="mx-auto max-w-md rounded-2xl bg-sand-light/50 p-6 text-center text-sm text-ink-soft">
        Please <a href={`/login?next=${encodeURIComponent("/messages")}`} className="font-semibold text-spice">sign in again</a> to open your messages.
      </p>
    );

  return (
    <div className="grid h-[calc(100dvh-9rem)] min-h-[28rem] overflow-hidden rounded-2xl border border-muted-border bg-white md:grid-cols-[20rem_1fr]">
      <aside className={`${selected ? "hidden md:flex" : "flex"} flex-col overflow-y-auto border-muted-border md:border-r`}>
        <h2 className="border-b border-muted-border px-4 py-3 font-display text-lg font-semibold text-kerala-green">Messages</h2>
        {error && <p role="alert" className="m-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
        {convs === null && !error && <p className="p-4 text-sm text-ink-soft">Loading conversations…</p>}
        {convs?.length === 0 && (
          <p className="p-4 text-sm text-ink-soft">No conversations yet. Open a contributor’s profile and choose “Message” to start one.</p>
        )}
        {convs?.map((c) => {
          const other = c.participants.find((p) => p !== uid) ?? "";
          const m = c.members?.[other];
          const unread = c.unread?.[uid] ?? 0;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelected(c.id)}
              className={`flex items-center gap-3 border-b border-muted-border px-4 py-3 text-left hover:bg-sand-light/40 ${c.id === selected ? "bg-sand-light/60" : ""}`}
            >
              <Avatar name={m?.name ?? "?"} src={m?.avatar} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-ink">{m?.name ?? "Community member"}</span>
                  <span className="shrink-0 text-[11px] text-ink-soft">{time(c.last_message?.at)}</span>
                </span>
                <span className="block truncate text-xs text-ink-soft">
                  {c.last_message ? (c.last_message.sender_id === uid ? "You: " : "") + (c.last_message.has_image && !c.last_message.text ? "📷 Photo" : c.last_message.text) : "No messages yet"}
                </span>
              </span>
              {unread > 0 && (
                <span aria-label={`${unread} unread`} className="min-w-5 rounded-full bg-spice px-1.5 text-center text-[11px] font-bold leading-5 text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </button>
          );
        })}
      </aside>

      <section className={`${selected ? "flex" : "hidden md:flex"} min-h-0 flex-col`}>
        {current ? (
          <Thread key={current.id} uid={uid} conv={current} onBack={() => setSelected(null)} />
        ) : (
          <p className="m-auto p-6 text-center text-sm text-ink-soft">Select a conversation to start chatting.</p>
        )}
      </section>
    </div>
  );
}

function Thread({ uid, conv, onBack }: { uid: string; conv: Conv; onBack: () => void }) {
  const other = conv.participants.find((p) => p !== uid) ?? "";
  const who = conv.members?.[other];
  const [live, setLive] = useState<Msg[] | null>(null);
  const [older, setOlder] = useState<Msg[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    let off = () => {};
    let dead = false;
    loadClientFirestore()
      .then(({ fs, db }) => {
        if (dead) return;
        const q = fs.query(fs.collection(db, "conversations", conv.id, "messages"), fs.orderBy("created_at", "desc"), fs.limit(PAGE));
        off = fs.onSnapshot(
          q,
          (snap) => {
            setLive(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, "id">), snap: d })));
            setHasMore(snap.docs.length === PAGE);
            setError(null);
          },
          () => setError("Could not load messages. You may no longer have access to this conversation."),
        );
      })
      .catch(() => setError("Could not load messages."));
    return () => {
      dead = true;
      off();
    };
  }, [conv.id]);

  const messages = useMemo(() => {
    const seen = new Set<string>();
    return [...(live ?? []), ...older]
      .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }, [live, older]);

  // Mark as read whenever something unread is on screen.
  const unread = conv.unread?.[uid] ?? 0;
  useEffect(() => {
    if (unread > 0) void api({ op: "read", conversationId: conv.id });
  }, [unread, conv.id]);

  useEffect(() => {
    if (!older.length) bottom.current?.scrollIntoView({ block: "end" });
  }, [live, older.length]);

  const loadOlder = useCallback(async () => {
    const oldest = messages[0] as (Msg & { snap?: unknown }) | undefined;
    if (!oldest?.snap) return;
    setLoadingOlder(true);
    try {
      const { fs, db } = await loadClientFirestore();
      const q = fs.query(fs.collection(db, "conversations", conv.id, "messages"), fs.orderBy("created_at", "desc"), fs.startAfter(oldest.snap as never), fs.limit(PAGE));
      const snap = await fs.getDocs(q);
      setOlder((o) => [...o, ...snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, "id">), snap: d }))]);
      setHasMore(snap.docs.length === PAGE);
    } catch {
      setError("Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  }, [conv.id, messages]);

  function pick(f: File | undefined) {
    if (!f) return;
    if (!TYPES.includes(f.type)) return setError("Only JPEG, PNG and WebP photos can be sent.");
    if (f.size > MAX_IMG) return setError("Photos must be smaller than 5 MB.");
    setError(null);
    setFile(f);
  }

  async function send() {
    if (sending || (!text.trim() && !file)) return;
    setSending(true);
    setError(null);
    let imageUrl: string | undefined;
    if (file) {
      setPct(0);
      const up = await uploadChatImage(file, conv.id, setPct);
      setPct(null);
      if (!up.url) {
        setSending(false);
        return setError(up.error ?? "Upload failed"); // draft and photo stay so the user can retry
      }
      imageUrl = up.url;
    }
    const res = await api({ op: "send", to: other, text, imageUrl });
    setSending(false);
    if (res.error) return setError(res.error);
    setText("");
    setFile(null);
  }

  const lastMine = [...messages].reverse().find((m) => m.sender_id === uid);
  const seenAt = conv.last_read?.[other];

  return (
    <>
      <header className="flex items-center gap-3 border-b border-muted-border px-3 py-2.5">
        <button type="button" onClick={onBack} aria-label="Back to conversations" className="rounded-lg p-2 text-ink hover:bg-sand-light/50 md:hidden">←</button>
        <Avatar name={who?.name ?? "?"} src={who?.avatar} />
        <a href={`/profile/${other}`} className="truncate text-sm font-semibold text-ink hover:text-kerala-green">{who?.name ?? "Community member"}</a>
      </header>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-sand-light/20 px-3 py-4">
        {hasMore && (
          <button type="button" onClick={loadOlder} disabled={loadingOlder} className="mx-auto block rounded-full border border-muted-border bg-white px-4 py-1 text-xs text-ink-soft">
            {loadingOlder ? "Loading…" : "Load older messages"}
          </button>
        )}
        {live === null && !error && <p className="text-center text-sm text-ink-soft">Loading messages…</p>}
        {live?.length === 0 && <p className="py-8 text-center text-sm text-ink-soft">No messages yet. Say hello 👋</p>}
        {messages.map((m) => {
          const mine = m.sender_id === uid;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-kerala-green text-white" : "bg-white text-ink shadow-sm"}`}>
                {m.image_url && (
                  <a href={m.image_url} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.image_url} alt="Shared photo" loading="lazy" className="mb-1 max-h-64 rounded-lg object-cover" />
                  </a>
                )}
                {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                <p className={`mt-1 text-[10px] ${mine ? "text-white/70" : "text-ink-soft"}`}>
                  {time(m.created_at)}
                  {mine && m.id === lastMine?.id && (seenAt && seenAt >= m.created_at ? " · Seen" : " · Sent")}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      {error && <p role="alert" className="border-t border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      {preview && (
        <div className="flex items-center gap-3 border-t border-muted-border px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Selected photo preview" className="h-14 w-14 rounded-lg object-cover" />
          <div className="min-w-0 flex-1 text-xs text-ink-soft">
            <p className="truncate">{file?.name}</p>
            {pct !== null && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted-border"><div className="h-full bg-kerala-green transition-all" style={{ width: `${pct}%` }} /></div>}
          </div>
          <button type="button" onClick={() => setFile(null)} disabled={sending} className="text-xs text-red-600 hover:underline">Remove</button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex items-end gap-2 border-t border-muted-border p-2"
      >
        <label className="cursor-pointer rounded-lg p-2 text-lg hover:bg-sand-light/50" title="Attach a photo">
          📷
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={sending} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Write a message…"
          className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-muted-border px-3 py-2 text-sm outline-none focus:border-kerala-green"
        />
        <button type="submit" disabled={sending || (!text.trim() && !file)} className="rounded-full bg-kerala-green px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {sending ? "Sending…" : "Send"}
        </button>
      </form>
    </>
  );
}
