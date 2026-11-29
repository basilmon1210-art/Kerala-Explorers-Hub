import { NextResponse } from "next/server";
import { getSessionProfile } from "@/lib/auth";

/** GET — who am I? Used by the header. The server is the only authority on roles. */
export async function GET() {
  const session = await getSessionProfile();
  const headers = { "Cache-Control": "no-store" };
  if (!session) return NextResponse.json({ user: null }, { headers });
  const { profile } = session;
  return NextResponse.json(
    {
      user: {
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        role: profile.role,
        is_super_admin: profile.is_super_admin,
      },
    },
    { headers },
  );
}
