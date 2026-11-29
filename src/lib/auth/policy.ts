/**
 * Pure authorization policy for account administration — no I/O, so it is unit-tested
 * (tests/policy.test.ts). Every server action that changes roles or statuses calls
 * `authorizeAdminAction` with data it loaded itself from `roles/{uid}`; nothing here ever
 * reads client-supplied role information.
 */

export type Role = "admin" | "moderator" | "user";
export type Status = "active" | "suspended" | "banned";

export interface Account {
  id: string;
  role: Role;
  status: Status;
  is_super_admin: boolean;
}

export type AdminAction =
  | "suspend"
  | "ban"
  | "restore"
  | "set_role_moderator"
  | "set_role_user"
  | "promote_admin"
  | "remove_admin";

export type Decision = { ok: true } | { ok: false; reason: string };

const deny = (reason: string): Decision => ({ ok: false, reason });

/** Is the actor allowed to perform `action` on `target`? */
export function authorizeAdminAction(actor: Account, target: Account, action: AdminAction): Decision {
  const actorIsStaff = actor.is_super_admin || (actor.role === "admin" && actor.status === "active");
  if (!actorIsStaff) return deny("Administrator access required");
  if (actor.id === target.id) return deny("You cannot change your own account");

  // The Super Administrator is immutable through the application — for EVERYONE.
  if (target.is_super_admin) return deny("The Super Administrator account is protected");

  // Administrator accounts are managed by the Super Administrator only.
  if (target.role === "admin" && !actor.is_super_admin) {
    return deny("Only the Super Administrator can manage administrator accounts");
  }
  if ((action === "promote_admin" || action === "remove_admin") && !actor.is_super_admin) {
    return deny("Only the Super Administrator can add or remove administrators");
  }
  if (action === "promote_admin" && target.role === "admin") return deny("Already an administrator");
  if (action === "remove_admin" && target.role !== "admin") return deny("Not an administrator");

  // Lifting a ban is a Super Administrator decision.
  if (action === "restore" && target.status === "banned" && !actor.is_super_admin) {
    return deny("Only the Super Administrator can lift a ban");
  }
  if (action === "restore" && target.status === "active") return deny("Account is already active");
  return { ok: true };
}

/**
 * A suspension with an expiry date lapses by itself. Bans never lapse.
 * `suspended_until` is an ISO string or null (= until restored).
 */
export function effectiveStatus(
  role: Record<string, any> | null | undefined,
  now: number = Date.now(),
): Status {
  const s = role?.status;
  if (s === "banned") return "banned";
  if (s === "suspended") {
    const until = role?.suspended_until ? new Date(role.suspended_until).getTime() : NaN;
    if (Number.isFinite(until) && until <= now) return "active";
    return "suspended";
  }
  return "active";
}

/** Contributing (commenting, uploading, writing, submitting…) requires an active account. */
export const canContribute = (status: Status) => status === "active";
