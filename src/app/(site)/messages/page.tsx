import type { Metadata } from "next";
import ChatApp from "@/components/chat/ChatApp";
import { requireActiveUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Messages", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Private conversations. `?to=<uid>` opens (or starts) a conversation with that member. */
export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  const { to } = await searchParams;
  const next = to ? `/messages?to=${encodeURIComponent(to)}` : "/messages";
  const user = await requireActiveUser(next);
  if(process.env.KEH_CHAT_ENABLED!=="true")return <p className="py-16 text-center">Messaging is temporarily offline.</p>;
  return (
    <div className="mx-auto max-w-5xl px-3 py-6 sm:px-6">
      <ChatApp uid={user.uid} startWith={to && /^[A-Za-z0-9_-]{1,128}$/.test(to) ? to : undefined} />
    </div>
  );
}
