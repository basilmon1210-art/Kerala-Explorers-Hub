import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { contributorError } from "@/lib/auth/guards";
import { driveConfigured, getConnection } from "@/lib/drive/api";

const noStore = { "Cache-Control": "private, no-store" };

/** GET — can the signed-in user upload? Never returns tokens. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ signedIn: false }, { headers: noStore });
  const [blocked, conn] = await Promise.all([contributorError(user.uid), driveConfigured() ? getConnection(user.uid) : null]);
  return NextResponse.json(
    {
      signedIn: true,
      configured: driveConfigured(),
      restricted: blocked,
      connected: conn?.status === "connected",
      revoked: conn?.status === "revoked",
      googleEmail: conn?.status === "connected" ? conn.google_email : null,
    },
    { headers: noStore },
  );
}
