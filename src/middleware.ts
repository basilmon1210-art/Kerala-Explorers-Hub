import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isFirebaseConfigured } from "@/lib/firebase/config";
import { hasServiceAccount } from "@/lib/firebase/runtime";
import { verifySessionCookie } from "@/lib/firebase/session";
import { adminDb } from "@/lib/firebase/firestore";
import { getEffectiveRole } from "@/lib/auth/roles";

/**
 * First gate for /admin and /moderator. Verifies the Firebase session cookie
 * and checks the server-side role document. (Every admin page and server
 * action re-checks with requireRole — this is defence in depth, not the
 * only check.)
 *
 * Public pages skip middleware entirely so they can be served from cache.
 */
export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const home = () => NextResponse.redirect(new URL("/", request.url));

  if (!isFirebaseConfigured || !hasServiceAccount()) return home();

  const user = await verifySessionCookie(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }

  let role: Record<string, unknown> | null = null;
  try {
    role = await adminDb.get<Record<string, unknown>>("roles", user.uid);
  } catch (err) {
    unstable_rethrow(err);
    return home(); // fail closed
  }
  const profile = role
    ? { role: String(role.role ?? "user"), is_super_admin: role.is_super_admin === true, status: String(role.status ?? "active") }
    : null;
  const effective = getEffectiveRole(profile, user.emailVerified ? user.email : undefined);
  const active = profile?.status === "active" && !role?.deleting;

  if (path.startsWith("/admin") && !(effective === "admin" && active)) return home();
  if (path.startsWith("/moderator") && !(active && (effective === "admin" || effective === "moderator"))) return home();
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/moderator/:path*"] };
