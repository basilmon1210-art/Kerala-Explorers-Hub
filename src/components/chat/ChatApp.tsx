"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "@firebase/auth";
import { getClientAuth } from "@/lib/firebase/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowser, releaseChat, renewChat } from "@/lib/supabase/browser";
import {recover,type Cursor} from "@/lib/chat-recovery";
import { compressImage,sendChatPhoto, validateImage } from "@/services/imageService";
import VerifiedTick from "@/components/common/VerifiedTick";

interface Conv {
  id: string;
  participants: string[];
  members?: Record<
    string,
    { name?: string; avatar?: string | null; verified?: { name: string; description: string } | null }
  >;
  last_message?: { text: string; sender_id: string; has_image: boolean; at: string } | null;
  unread?: Record<string, number>;
  last_read?: Record<string, string>;
  updated_at?: string;
}
interface Msg {
  id: string;
  sender_id: string;
  text: string;
  has_image: boolean;
  created_at: string;
}

const MSG_COLS = "id,sender_id,body,image_path,legacy_drive_file_id,created_at";
const toMsg = (r: Record<string, any>): Msg => ({
  id: r.id,
  sender_id: r.sender_id,
  text: r.body ?? "",
  has_image: Boolean(r.image_path || r.legacy_drive_file_id),
  created_at: r.created_at,
});

/** Conversations the signed-in user belongs to (Row Level Security filters server-side) + the other person's public profile. */
async function fetchConversations(
  sb: SupabaseClient,
  uid: string,
  limit: number,
  cards: Map<string, any>,
  selected: string | null,
): Promise<Conv[]> {
  const { data, error } = await sb
    .from("conversations")
    .select("id,user_a,user_b,last_message,updated_at,conversation_members(user_id,unread,last_read_at)")
    .order("updated_at", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) throw error;
  const rows = data ?? [];
  if (selected && !rows.some((row) => row.id === selected)) {
    const { data: extra } = await sb
      .from("conversations")
      .select("id,user_a,user_b,last_message,updated_at,conversation_members(user_id,unread,last_read_at)")
      .eq("id", selected)
      .maybeSingle();
    if (extra) rows.push(extra);
  }
  const missing = rows.map((r) => (r.user_a === uid ? r.user_b : r.user_a)).filter((id) => !cards.has(id));
  for (let i = 0; i < missing.length; i += 50) {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid, op: "profiles", ids: missing.slice(i, i + 50) }),
    });
    if (!res.ok) throw new Error("Session expired");
    for (const p of await res.json()) cards.set(p.id, p);
  }
  return rows.map((r) => {
    const other = r.user_a === uid ? r.user_b : r.user_a;
    const p = cards.get(other);
    const unread: Record<string, number> = {};
    const last_read: Record<string, string> = {};
    for (const m of (r.conversation_members ?? []) as Array<{
      user_id: string;
      unread: number;
      last_read_at: string | null;
    }>) {
      unread[m.user_id] = m.unread;
      if (m.last_read_at) last_read[m.user_id] = m.last_read_at;
    }
    return {
      id: r.id,
      participants: [r.user_a, r.user_b],
      members: {
        [other]: {
          name: p?.full_name || p?.username || "Community member",
          avatar: p?.avatar_url ?? null,
          verified: p?.verified ?? null,
        },
      },
      last_message: r.last_message,
      unread,
      last_read,
      updated_at: r.updated_at,
    } as Conv;
  });
}

const PAGE = 30;
// Postgres trims trailing fractional zeros. Pad them for precise ordering and receipts.
const timeKey = (s: string) => s.slice(0, 19) + "." + (s.match(/\.(\d+)/)?.[1] ?? "").padEnd(6, "0");
const time = (iso?: string) =>
  iso ? new Date(iso).toLocaleString("en-IN", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }) : "";

async function api(body: Record<string, unknown>): Promise<{ id?: string; error?: string }> {
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal:AbortSignal.timeout(25000),body: JSON.stringify({ uid: getClientAuth().currentUser?.uid, ...body }),
    });
    return (await res.json()) as { id?: string; error?: string };
  } catch {
    return { error: "Network problem. Please try again." };
  }
}

function ChatPhoto({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="mb-1 text-xs italic opacity-70">📷 Photo unavailable</p>;
  return (
    <a href={src} target="_blank" rel="noopener noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Shared photo"
        loading="lazy"
        onError={() => setFailed(true)}
        className="mb-1 max-h-64 rounded-lg object-cover"
      />
    </a>
  );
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

export default function ChatApp(props:{uid:string;startWith?:string}){return <Session key={props.uid} {...props}/>;}
function Session({ uid, startWith }: { uid: string; startWith?: string }) {
  const [ready, setReady] = useState<"loading" | "signed-in" | "signed-out">("loading");
  const [convs, setConvs] = useState<Conv[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  // The browser SDK needs its own Firebase sign-in (the server session cookie is separate).
  const cards = useRef(new Map<string, any>());
  const [limit, setLimit] = useState(50);
  const [opened, setOpened] = useState<string | null>(null);
  useEffect(() => {
    let generation = 0;let retryRenew=()=>{};const online=()=>retryRenew();window.addEventListener("online",online);
    let timer: ReturnType<typeof setTimeout>;
    const clear = () => {
      clearTimeout(timer);
      releaseChat(uid);
      cards.current = new Map();
      setConvs(null);
      setSelected(null);
      setOpened(null);
      setReady("signed-out");
    };
    const unsubscribe = onAuthStateChanged(getClientAuth(), (user) => {
      const seq = ++generation;
      if (user?.uid !== uid) return clear();
      let renewing=false;
      const renew = async () => {
        if(renewing||seq!==generation)return;
        renewing=true;clearTimeout(timer);
        try {
          const expiry = await renewChat(uid);
          if (seq !== generation) return;
          setReady("signed-in");
          const left = expiry - Date.now();
          timer = setTimeout(left <= 90000 ? clear : renew, Math.max(0, left - (left <= 90000 ? 0 : 60000)));
        } catch {
          if(seq===generation){
            if(getClientAuth().currentUser?.uid!==uid)clear();
            else if(!navigator.onLine){setError("Offline. Reconnecting when available.");}
            else clear();
          }
        }
        finally{renewing=false;}
      };
      retryRenew=()=>void renew();
      void renew();
    });
    return () => {
      generation++;
      clearTimeout(timer);
      window.removeEventListener("online",online);unsubscribe();
      releaseChat(uid);
    };
  }, [uid]);

  // Conversation list: one query on load, then one refetch (debounced) whenever Realtime reports a change.
  useEffect(() => {
    if (ready !== "signed-in") return;
    let dead = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sb: SupabaseClient | undefined;
    let channel: ReturnType<SupabaseClient["channel"]> | undefined;
    let request = 0;
    const load = async () => {
      const version = ++request;
      try {
        const rows = await fetchConversations(sb as SupabaseClient, uid, limit, cards.current, opened);
        if (!dead && request === version) {
          setConvs(rows);
          setError(null);
        }
      } catch {
        if (!dead) setError("Could not load your conversations. Please refresh.");
      }
    };
    (async () => {
      try {
        sb = await getSupabaseBrowser(uid);
        if (dead) return;
        void load();
        const kick = () => {
          clearTimeout(timer);
          timer = setTimeout(load, 300);
        };
        channel = sb
          .channel(`chat-list-${uid}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, kick)
          .on("postgres_changes", { event: "*", schema: "public", table: "conversation_members" }, kick)
          .subscribe((status) => {
            if (status === "SUBSCRIBED" && !dead) kick();
          });
      } catch {
        if (!dead) setError("Could not load your conversations. Please refresh.");
      }
    })();
    return () => {
      dead = true;
      clearTimeout(timer);
      if (channel && sb) void sb.removeChannel(channel); // no leaked subscriptions
    };
  }, [ready, uid, limit, opened]);

  // /messages?to=<uid> opens (or creates) the conversation with that person.
  useEffect(() => {
    if (ready !== "signed-in" || !startWith) return;
    let dead = false;
    void api({ uid, op: "open", to: startWith }).then((r) => {
      if (dead) return;
      if (r.id) {
        setOpened(r.id);
        setSelected(r.id);
      } else setError(r.error ?? "Could not open conversation");
    });
    return () => {
      dead = true;
    };
  }, [ready, startWith, uid]);

  const current = convs?.find((c) => c.id === selected) ?? null;

  if (ready === "loading") return <p className="py-16 text-center text-sm text-ink-soft">Loading…</p>;
  if (ready === "signed-out")
    return (
      <p className="mx-auto max-w-md rounded-2xl bg-sand-light/50 p-6 text-center text-sm text-ink-soft">
        Please{" "}
        <a href={`/login?next=${encodeURIComponent("/messages")}`} className="font-semibold text-spice">
          sign in again
        </a>{" "}
        to open your messages.
      </p>
    );

  return (
    <div className="grid h-[calc(100dvh-9rem)] min-h-[28rem] overflow-hidden rounded-2xl border border-muted-border bg-white md:grid-cols-[20rem_1fr]">
      <aside className={`${selected ? "hidden md:flex" : "flex"} flex-col overflow-y-auto border-muted-border md:border-r`}>
        <h2 className="border-b border-muted-border px-4 py-3 font-display text-lg font-semibold text-kerala-green">
          Messages
        </h2>
        {error && (
          <p role="alert" className="m-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">
            {error}
          </p>
        )}
        {convs === null && !error && <p className="p-4 text-sm text-ink-soft">Loading conversations…</p>}
        {convs?.length === 0 && (
          <p className="p-4 text-sm text-ink-soft">
            No conversations yet. Open a contributor’s profile and choose “Message” to start one.
          </p>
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
                  <span className="flex min-w-0 items-center gap-1 text-sm font-semibold text-ink">
                    <span className="truncate">{m?.name ?? "Community member"}</span>
                    {m?.verified && <VerifiedTick label={m.verified.name} description={m.verified.description} />}
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-soft">{time(c.last_message?.at)}</span>
                </span>
                <span className="block truncate text-xs text-ink-soft">
                  {c.last_message
                    ? (c.last_message.sender_id === uid ? "You: " : "") +
                      (c.last_message.has_image && !c.last_message.text ? "📷 Photo" : c.last_message.text)
                    : "No messages yet"}
                </span>
              </span>
              {unread > 0 && (
                <span
                  aria-label={`${unread} unread`}
                  className="min-w-5 rounded-full bg-spice px-1.5 text-center text-[11px] font-bold leading-5 text-white"
                >
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </button>
          );
        })}
        {convs && convs.length >= limit && limit < 1000 && (
          <button onClick={() => setLimit((n) => n + 50)} className="p-3 text-sm text-spice">
            Load more conversations
          </button>
        )}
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
  const exhausted = useRef(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const [typing, setTyping] = useState(false);
  const sentTyping = useRef(0);
  function signalTyping() {
    if (Date.now() - sentTyping.current < 3000) return;
    sentTyping.current = Date.now();
    void getSupabaseBrowser(uid)
      .then((sb) => sb.rpc("chat_type", { p_conv: conv.id }))
      .catch(() => {});
  }
  useEffect(() => {
    let dead = false;
    let timer: ReturnType<typeof setTimeout>;
    let channel: ReturnType<SupabaseClient["channel"]> | undefined;
    let retry:ReturnType<typeof setTimeout>,delay=2000,resume=()=>{};
    let client: SupabaseClient | undefined;
    void getSupabaseBrowser(uid)
      .then((sb) => {
        if (dead) return;
        client = sb;
        let cursor:Cursor|null=null, busy=false, queued=false;
        const active=()=>!dead&&getClientAuth().currentUser?.uid===uid;
        const refresh=async()=>{
          if(!active())return;
          if(busy){queued=true;return;}
          busy=true;
          try{
           do{
            queued=false;
            await recover<Cursor & Record<string,any>>(cursor,PAGE,async after=>{
              let q=sb.from("messages").select(MSG_COLS).eq("conversation_id",conv.id);
              if(after)q=q.or(`created_at.gt.${after.created_at},and(created_at.eq.${after.created_at},id.gt.${after.id})`);
              const {data,error}=await q.order("created_at",{ascending:!!after}).order("id",{ascending:!!after}).limit(PAGE);
              if(error)throw error;
              return data??[];
            },active,(rows,next,initial)=>{
              cursor=next;
              if(initial)setHasMore(rows.length===PAGE&&!exhausted.current);
              if(initial||rows.length)setLive(cur=>Array.from(new Map([...(cur??[]),...rows.map(toMsg)].map(m=>[m.id,m])).values()));
            });
           }while(active()&&queued);
           if(active())setError(null);
          }catch{
            if(active()){
              setError("Messages interrupted. Retrying…");
              clearTimeout(retry);retry=setTimeout(()=>void refresh(),delay);delay=Math.min(60000,delay*2);
            }
          }finally{busy=false;}
        };
        resume=()=>{if(!document.hidden)void refresh()};
        window.addEventListener("online",resume);
        document.addEventListener("visibilitychange",resume);
        void refresh();
        const filter = "conversation_id=eq." + conv.id;
        channel = sb
          .channel("chat-" + conv.id)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, (p) => {
            if (dead) return;
            if(!active())return;
            setLive((cur) => cur?.some(m=>m.id===p.new.id)?cur:[toMsg(p.new), ...(cur ?? [])]);
            setTyping(false);
          })
          .on("postgres_changes", { event: "*", schema: "public", table: "chat_typing", filter }, (p) => {
            if (dead || !("user_id" in p.new) || p.new.user_id !== other) return;
            clearTimeout(timer);
            setTyping(true);
            timer = setTimeout(() => setTyping(false), 5000);
          })
          .subscribe((status) => {
            if (dead) return;
            if (status === "SUBSCRIBED") {
              setError(null);
              void refresh();
            }
            if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
              void refresh();
              setError("Live updates interrupted. Reconnecting…");
            }
          });
      })
      .catch(() => {
        if (!dead) setError("Chat unavailable.");
      });
    return () => {
      dead = true;
      clearTimeout(timer);
      clearTimeout(retry);window.removeEventListener("online",resume);document.removeEventListener("visibilitychange",resume);
      if (channel && client) void client.removeChannel(channel);
    };
  }, [conv.id, uid, other]);

  const messages = useMemo(() => {
    const seen = new Set<string>();
    return [...(live ?? []), ...older]
      .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
      .sort((a, b) => timeKey(a.created_at).localeCompare(timeKey(b.created_at)) || (a.id < b.id ? -1 : 1));
  }, [live, older]);

  // Mark as read whenever something unread is on screen.
  const unread = conv.unread?.[uid] ?? 0;
  useEffect(() => {
    const latest = messages.at(-1)?.id;
    if (!latest || !unread) return;
    const read = () => {
      if (!document.hidden) void api({ uid, op: "read", conversationId: conv.id, latest });
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [unread, conv.id, uid, messages]);

  useEffect(() => {
    if (!older.length) bottom.current?.scrollIntoView({ block: "end" });
  }, [live, older.length]);

  const loadOlder = useCallback(async () => {
    const oldest = messages[0];
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const sb = await getSupabaseBrowser(uid);
      const { data, error: e } = await sb
        .from("messages")
        .select(MSG_COLS)
        .eq("conversation_id", conv.id)
        .or(`created_at.lt.${oldest.created_at},and(created_at.eq.${oldest.created_at},id.lt.${oldest.id})`)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(PAGE);
      if (e) throw e;
      setOlder((o) => [...o, ...(data ?? []).map(toMsg)]);
      exhausted.current = (data ?? []).length < PAGE;
      setHasMore(!exhausted.current);
    } catch {
      setError("Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  }, [conv.id, messages, uid]);

  function pick(f: File | undefined) {
    if (!f) return;
    const bad = validateImage(f);
    if (bad) return setError(bad);
    setError(null);
    setFile(f);
  }

  const pending=useRef<{submission:string;text:string;file:File|null;compressed?:File}|null>(null);
  const locked=useRef(false);
  async function send(){
    if(locked.current||(!text.trim()&&!file)||getClientAuth().currentUser?.uid!==uid)return;
    locked.current=true;setSending(true);setError(null);
    try{
      const body=text.trim();
      if(!pending.current||pending.current.text!==body||pending.current.file!==file)
        pending.current={submission:crypto.randomUUID(),text:body,file};
      const draft=pending.current;
      if(file){setPct(0);draft.compressed??=await compressImage(file,1600);}
      if(getClientAuth().currentUser?.uid!==uid)return;
      const result=draft.compressed?await sendChatPhoto(draft.compressed,draft.submission,uid,other,body,setPct):
        await api({uid,op:"send",to:other,text:body,submission:draft.submission});
      if(result.error)return setError(result.error);
      pending.current=null;setText("");setFile(null);
    }catch{setError("Could not confirm delivery. Retry this draft.");}
    finally{setPct(null);locked.current=false;setSending(false);}
  }

  const lastMine = [...messages].reverse().find((m) => m.sender_id === uid);
  const seenAt = conv.last_read?.[other];

  return (
    <>
      <header className="flex items-center gap-3 border-b border-muted-border px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="rounded-lg p-2 text-ink hover:bg-sand-light/50 md:hidden"
        >
          ←
        </button>
        <Avatar name={who?.name ?? "?"} src={who?.avatar} />
        <a href={`/profile/${other}`} className="truncate text-sm font-semibold text-ink hover:text-kerala-green">
          {who?.name ?? "Community member"}
        </a>
        {who?.verified && <VerifiedTick label={who.verified.name} description={who.verified.description} />}
        {typing && (
          <span role="status" className="text-xs text-ink-soft">
            Typing…
          </span>
        )}
      </header>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-sand-light/20 px-3 py-4">
        {hasMore && (
          <button
            type="button"
            onClick={loadOlder}
            disabled={loadingOlder}
            className="mx-auto block rounded-full border border-muted-border bg-white px-4 py-1 text-xs text-ink-soft"
          >
            {loadingOlder ? "Loading…" : "Load older messages"}
          </button>
        )}
        {live === null && !error && <p className="text-center text-sm text-ink-soft">Loading messages…</p>}
        {live?.length === 0 && <p className="py-8 text-center text-sm text-ink-soft">No messages yet. Say hello 👋</p>}
        {messages.map((m) => {
          const mine = m.sender_id === uid;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${mine ? "bg-kerala-green text-white" : "bg-white text-ink shadow-sm"}`}
              >
                {m.has_image && <ChatPhoto src={`/api/chat/image?c=${conv.id}&m=${m.id}`} />}
                {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                <p className={`mt-1 text-[10px] ${mine ? "text-white/70" : "text-ink-soft"}`}>
                  {time(m.created_at)}
                  {mine &&
                    m.id === lastMine?.id &&
                    (seenAt && timeKey(seenAt) >= timeKey(m.created_at) ? " · Seen" : " · Sent")}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      {error && (
        <p role="alert" className="border-t border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}
      {preview && (
        <div className="flex items-center gap-3 border-t border-muted-border px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Selected photo preview" className="h-14 w-14 rounded-lg object-cover" />
          <div className="min-w-0 flex-1 text-xs text-ink-soft">
            <p className="truncate">{file?.name}</p>
            {pct !== null && (
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted-border">
                <div className="h-full bg-kerala-green transition-all" style={{ width: `${pct}%` }} />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFile(null)}
            disabled={sending}
            className="text-xs text-red-600 hover:underline"
          >
            Remove
          </button>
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
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={sending}
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <textarea disabled={sending}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (e.target.value.trim()) signalTyping();
          }}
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
        <button
          type="submit"
          disabled={sending || (!text.trim() && !file)}
          className="rounded-full bg-kerala-green px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {sending ? "Sending…" : "Send"}
        </button>
      </form>
    </>
  );
}
