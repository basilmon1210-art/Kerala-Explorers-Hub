import { NextResponse, type NextRequest } from "next/server";
import { reconcileAll } from "@/lib/drive/sync";
import { siteUrl } from "@/lib/site";

const safeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

/** POST (scheduler only, `x-cron-secret`) — full reconciliation + push-channel renewal. */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16 || !safeEqual(secret, req.headers.get("x-cron-secret") ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await reconcileAll(process.env.SITE_URL ? siteUrl() : null);
  return NextResponse.json(result);
}
