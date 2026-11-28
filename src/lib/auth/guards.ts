import { cache } from "react";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/firebase/firestore";
import { requireUser } from "@/lib/auth";
import { effectiveStatus, type Status } from "@/lib/auth/policy";

/**
 * Server-side checks for community actions. The status comes from the server-only
 * `roles/{uid}` document on EVERY call — never from the client, never from a cookie claim.
 */

export interface ContributorState {
  status: Status;
  reason: string | null;
  until: string | null;
}

export const getContributorState = cache(async (uid: string): Promise<ContributorState> => {
  const role = await adminDb.get<Record<string, any>>("roles", uid);
  // Super administrators are never restricted.
  if (role?.is_super_admin === true) return { status: "active", reason: null, until: null };
  const status = effectiveStatus(role);
  return {
    status,
    reason: status === "active" ? null : (role?.status_reason ?? null),
    until: status === "suspended" ? (role?.suspended_until ?? null) : null,
  };
});

export function restrictionMessage(s: ContributorState): string {
  if (s.status === "banned") return "Your account has been banned from contributing.";
  const until = s.until ? ` until ${new Date(s.until).toLocaleDateString("en-IN")}` : "";
  return `Your account is suspended${until}. You can still browse the site, but you can't post, upload or submit content.`;
}

/** For API routes / server actions: returns an error message, or null when allowed. */
export async function contributorError(uid: string): Promise<string | null> {
  const s = await getContributorState(uid);
  return s.status === "active" ? null : restrictionMessage(s);
}

/**
 * For pages: signed-out → /login?next=<page> (returns after sign-in);
 * suspended/banned → /account-restricted. Returns the verified user.
 */
export async function requireActiveUser(next: string) {
  const user = await requireUser(next);
  const state = await getContributorState(user.uid);
  if (state.status !== "active") redirect("/account-restricted");
  return user;
}
