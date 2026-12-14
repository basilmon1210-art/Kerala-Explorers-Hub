"use client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getClientAuth } from "@/lib/firebase/client";

// One client per signed-in identity. Never reuse a websocket across accounts.
let current: { uid: string; client: Promise<SupabaseClient> } | undefined;
export function releaseChat(uid: string) {
  if (current?.uid !== uid) return;
  const old = current;
  current = undefined;
  void old.client
    .then(async (sb) => {
      await sb.removeAllChannels();
      sb.realtime.disconnect();
    })
    .catch(() => {});
}
export async function renewChat(uid: string) {
  const user = getClientAuth().currentUser;
  if (user?.uid !== uid) throw new Error("Account changed");
  const res = await fetch("/api/auth/claims", { method: "POST", headers: { "x-keh-uid": uid }, cache: "no-store" });
  if (!res.ok) throw new Error("Chat unavailable");
  const { updated, expires } = await res.json();
  const token = await user.getIdTokenResult(updated);
  if (token.claims.role !== "authenticated") await user.getIdToken(true);
  if (getClientAuth().currentUser !== user) throw new Error("Account changed");
  if (current?.uid === uid) await (await current.client).realtime.setAuth(await user.getIdToken());
  return expires as number;
}
export function getSupabaseBrowser(uid: string): Promise<SupabaseClient> {
  if (current && current.uid !== uid) releaseChat(current.uid);
  current ??= {
    uid,
    client: import("@supabase/supabase-js").then(({ createClient }) => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!url || !key) throw new Error("Chat unavailable");
      return createClient(url, key, {
        accessToken: async () => {
          const user = getClientAuth().currentUser;
          if (user?.uid !== uid) throw new Error("Account changed");
          return user.getIdToken();
        },
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
    }),
  };
  return current.client;
}
