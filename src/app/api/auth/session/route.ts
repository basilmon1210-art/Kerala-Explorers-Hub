import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE_S, isFirebaseConfigured } from "@/lib/firebase/config";
import { hasServiceAccount } from "@/lib/firebase/runtime";
import { createSessionCookie, verifySessionCookie } from "@/lib/firebase/session";
import { adminDb } from "@/lib/firebase/firestore";
import { ensureUserDocs } from "@/lib/auth/users";
import { applySuperAdminOverride } from "@/lib/auth/roles";
import { homeForRole } from "@/lib/auth";
import { SESSION_HINT_COOKIE } from "@/lib/auth/hint";
import type { UserRole } from "@/types/entities";

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

/**
 * POST { idToken } — called by the browser right after Firebase sign-in.
 * Exchanges the ID token for an httpOnly session cookie, provisions the
 * user's documents on first login and returns where to send them.
 */
export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured || !hasServiceAccount()) {
    return NextResponse.json({ error: "Authentication is not configured" }, { status: 503 });
  }
  // CSRF: only accept same-origin calls.
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as { idToken?: unknown } | null;
  if (typeof body?.idToken !== "string" || body.idToken.length < 20) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  let cookie: string;
  try {
    cookie = await createSessionCookie(body.idToken);
  } catch (err) {
    unstable_rethrow(err);
    console.error("[AUTH] createSessionCookie failed:", err);
    return NextResponse.json({ error: "Sign-in failed. Please try again." }, { status: 401 });
  }
  const user = await verifySessionCookie(cookie);
  if (!user) return NextResponse.json({ error: "Sign-in failed" }, { status: 401 });

  if (await adminDb.get("deletionJobs", user.uid)) return NextResponse.json({ error: "Account closed." }, { status: 403 });
  const role = await adminDb.get<Record<string, unknown>>("roles", user.uid);
  if (!role) await ensureUserDocs(user);
  // Banned accounts cannot sign in. Suspended accounts can browse; contributing is blocked per action.
  if (role?.status === "banned" && role.is_super_admin !== true) {
    return NextResponse.json({ error: "This account has been banned." }, { status: 403 });
  }
  if (role) await adminDb.update("users", user.uid, { last_login: new Date().toISOString() }).catch(() => {});

  const effective = applySuperAdminOverride(
    { role: String(role?.role ?? "user"), is_super_admin: role?.is_super_admin === true },
    user.emailVerified ? user.email : undefined,
  );
  // Env-bootstrapped super admin (verified email only): persist it in roles/{uid} so Firestore and
  // Storage Security Rules — which only read that document — agree with the server.
  if (effective.is_super_admin && role?.is_super_admin !== true) {
    await adminDb.upsert("roles", user.uid, {
      role: "admin",
      is_super_admin: true,
      status: "active",
      promoted_at: new Date().toISOString(),
    });
  }

  const res = NextResponse.json({ ok: true, next: homeForRole(effective.role as UserRole) });
  res.cookies.set(SESSION_COOKIE, cookie, { ...cookieOpts, maxAge: SESSION_MAX_AGE_S });
  res.cookies.set(SESSION_HINT_COOKIE, "1", { ...cookieOpts, httpOnly: false, maxAge: SESSION_MAX_AGE_S });
  return res;
}

/** DELETE — sign out (clears the session cookie). */
export async function DELETE(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return new Response(null, { status: 403 });
  if (process.env.KEH_CHAT_ENABLED === "true") {
    const user = await verifySessionCookie(req.cookies.get(SESSION_COOKIE)?.value);
    if (user && /^[A-Za-z0-9_-]{1,128}$/.test(user.uid)) {
      const { sbCall } = await import("@/lib/db/supabase");
      await sbCall("PATCH", "chat_access", {
        query: new URLSearchParams({ uid: "eq." + user.uid }),
        body: { expires_at: "-infinity" },
      }).catch(() => {});
    }
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOpts, maxAge: 0 });
  res.cookies.set(SESSION_HINT_COOKIE, "", { ...cookieOpts, httpOnly: false, maxAge: 0 });
  return res;
}
