import { NextResponse, type NextRequest } from "next/server";
import { getConnection } from "@/lib/drive/api";
import { processChanges, verifyChannelToken } from "@/lib/drive/sync";

/**
 * Drive push notification receiver. Google sends headers only (no body). We accept a call only if
 * the channel token (a JWT we signed, bound to a uid) verifies AND the channel id is the one we
 * currently have registered for that user — old/forged channels are ignored.
 */
export async function POST(req: NextRequest) {
  const uid = await verifyChannelToken(req.headers.get("x-goog-channel-token"));
  const channelId = req.headers.get("x-goog-channel-id");
  if (!uid || !channelId) return NextResponse.json({ ok: false }, { status: 401 });
  if (req.headers.get("x-goog-resource-state") === "sync") return NextResponse.json({ ok: true }); // channel created

  const conn = await getConnection(uid);
  if (!conn || conn.status !== "connected" || conn.channel?.id !== channelId) return NextResponse.json({ ok: true, ignored: true });
  try {
    const r = await processChanges(uid);
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    console.error("[DRIVE] webhook processing failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false }, { status: 500 }); // Google retries with backoff
  }
}
