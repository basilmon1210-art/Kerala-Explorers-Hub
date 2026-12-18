import { cache } from "react";
import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { SESSION_COOKIE, isFirebaseConfigured } from "@/lib/firebase/config";
import { hasServiceAccount } from "@/lib/firebase/runtime";
import { verifySessionCookie, type SessionUser } from "@/lib/firebase/session";
import { applySuperAdminOverride } from "@/lib/auth/roles";
import { loadProfile } from "@/lib/auth/users";
import type { Profile, UserRole } from "@/types/entities";

/**
 * Server-side auth helpers. Every admin page AND every server action calls
 * requireRole — middleware is only the first gate, never the only one.
 *
 * The identity comes from a verified Firebase session cookie; the ROLE comes
 * from the server-only `roles/{uid}` document. Nothing the browser sends
 * (claims, localStorage, headers) is trusted for authorisation.
 */

/** Verified signed-in user (no role information). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Always touch cookies() first so any page calling this is rendered per request,
  // never accidentally prerendered at build time (when env vars may be absent).
  const store = await cookies();
  if (!isFirebaseConfigured || !hasServiceAccount()) return null;
  return verifySessionCookie(store.get(SESSION_COOKIE)?.value);
});

export const getSessionProfile = cache(
  async (): Promise<{ userId: string; profile: Profile } | null> => {
    const user = await getSessionUser();
    if (!user) return null;
    try {
      const profile = await loadProfile(user.uid);
      if (!profile) return null;
      // Env-based super-admin bootstrap only honours VERIFIED emails.
      const email = user.emailVerified ? user.email : undefined;
      return { userId: user.uid, profile: applySuperAdminOverride(profile, email) };
    } catch (err) {
      unstable_rethrow(err);
      console.error("[AUTH] profile load failed:", err);
      return null;
    }
  },
);

/** Redirects to /login unless a user is signed in. Returns the verified user. */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

/** Redirects away unless the current user holds one of `roles` and is active. */
export async function requireRole(...roles: UserRole[]): Promise<Profile> {
  const session = await getSessionProfile();
  if (!session) redirect("/login");
  const { profile } = session;

  // Super Admin always passes admin checks
  if (profile.is_super_admin && roles.includes("admin")) return profile;
  if (profile.status !== "active") redirect("/");
  if (!roles.includes(profile.role)) redirect("/");
  return profile;
}

export async function isSuperAdmin(): Promise<boolean> {
  const session = await getSessionProfile();
  return session?.profile.is_super_admin === true;
}

export async function requireSuperAdmin(): Promise<Profile> {
  const session = await getSessionProfile();
  if (!session) redirect("/login");
  if (!session.profile.is_super_admin) redirect("/");
  return session.profile;
}

/** Post-login landing route for a role. */
export function homeForRole(role: UserRole): string {
  if (role === "admin") return "/admin";
  if (role === "moderator") return "/moderator";
  return "/";
}
