"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { DEFAULT_BADGES, EXTRA_BADGES, type BadgeDef } from "@/lib/badges/defaults";
import { evaluateAutoBadges } from "@/lib/badges/award";
import { SLUG_RE, audit, bool, errorRedirect, num, opt, revalidateContent, slugify, text } from "@/lib/admin/helpers";
import { createNotification } from "@/services/notificationService";

/**
 * Badge administration. ONLY administrators can create/assign/revoke badges — users have no code
 * path (and Firestore rules deny any client write) that could award themselves a badge.
 */
const now = () => new Date().toISOString();
const BACK = "/admin/badges";
const COLORS = ["green", "spice", "sand", "blue"];
const RULES = ["approved_photos", "published_stories", "contributions"];

function fromReturn(fd: FormData) {
  const r = text(fd, "return_to");
  return r.startsWith("/admin/") ? r : BACK;
}

export async function saveBadgeAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = opt(fd, "id");
  const name = text(fd, "name");
  const slug = (text(fd, "slug") || slugify(name)).toLowerCase();
  const kind = text(fd, "kind") === "auto" ? "auto" : "manual";
  const ruleType = text(fd, "rule_type");
  const threshold = Math.trunc(num(fd, "threshold") ?? 0);
  if (!name || !SLUG_RE.test(slug)) redirect(errorRedirect(BACK, "A name and a valid slug are required"));
  if (!COLORS.includes(text(fd, "color"))) redirect(errorRedirect(BACK, "Choose a colour"));
  if (kind === "auto" && (!RULES.includes(ruleType) || threshold < 1)) redirect(errorRedirect(BACK, "Automatic badges need a rule and a threshold of at least 1"));
  const clash = await adminDb.list("badges", { where: [["slug", "==", slug]], select: ["slug"], limit: 2 });
  if (clash.some((b) => b.id !== id)) redirect(errorRedirect(BACK, "That slug is already used"));

  const data = {
    name, slug, description: text(fd, "description"), icon: text(fd, "icon") || "★", color: text(fd, "color"), kind,
    rule: kind === "auto" ? { type: ruleType, threshold } : null,
    is_active: bool(fd, "is_active"), is_public: bool(fd, "is_public"), is_tick: bool(fd, "is_tick"), display_order: Math.trunc(num(fd, "display_order") ?? 0), updated_at: now(),
  };
  if (id) {
    await adminDb.update("badges", id, data);
    await audit(admin.id, "update", "badges", id, data);
  } else {
    const newId = await adminDb.create("badges", { ...data, created_at: now() });
    await audit(admin.id, "create", "badges", newId, data);
  }
  revalidatePath(BACK);
  revalidateContent("badges");
  redirect(BACK);
}

/** Deleting a badge also removes every assignment of it. (Deactivating hides it without losing assignments.) */
export async function deleteBadgeAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = text(fd, "id");
  const grants = await adminDb.list("userBadges", { where: [["badge_id", "==", id]], select: ["badge_id"] });
  await adminDb.batch([...grants.map((g) => ({ op: "delete" as const, col: "userBadges", id: g.id })), { op: "delete" as const, col: "badges", id }]);
  await audit(admin.id, "delete", "badges", id, { assignments_removed: grants.length });
  revalidatePath(BACK);
  revalidateContent("badges", "userBadges");
  redirect(BACK);
}

async function installBadges(defs: BadgeDef[], action: string): Promise<void> {
  const admin = await requireRole("admin");
  const existing = new Set((await adminDb.list<{ slug: string }>("badges", { select: ["slug"] })).map((b) => b.slug));
  let created = 0;
  for (const b of defs) {
    if (existing.has(b.slug)) continue;
    await adminDb.create("badges", { ...b, is_tick: b.is_tick === true, is_active: true, is_public: true, created_at: now(), updated_at: now() });
    created++;
  }
  await audit(admin.id, action, "badges", undefined, { created });
  revalidatePath(BACK);
  revalidateContent("badges");
  redirect(BACK);
}

/** The original six starting badges. */
export async function installDefaultBadgesAction(): Promise<void> {
  return installBadges(DEFAULT_BADGES, "install_defaults");
}

/** Example badges, including the blue "Verified Account" tick. Safe to run any time; existing slugs are skipped. */
export async function installExtraBadgesAction(): Promise<void> {
  return installBadges(EXTRA_BADGES, "install_examples");
}

async function resolveUser(fd: FormData): Promise<string | null> {
  const uid = opt(fd, "user_id");
  if (uid) return (await adminDb.get("roles", uid)) ? uid : null;
  const email = opt(fd, "email")?.toLowerCase();
  if (!email) return null;
  const [u] = await adminDb.list("users", { where: [["email", "==", email]], select: ["email"], limit: 1 });
  return u?.id ?? null;
}

/** Grants (or re-grants) a badge. Manual-kind badges require a verification note. */
export async function assignBadgeAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const back = fromReturn(fd);
  const badgeId = text(fd, "badge_id");
  const [badge, uid] = await Promise.all([adminDb.get<Record<string, any>>("badges", badgeId), resolveUser(fd)]);
  if (!badge || !badge.is_active) redirect(errorRedirect(back, "Badge not found or inactive"));
  if (!uid) redirect(errorRedirect(back, "User not found"));
  const note = opt(fd, "note");
  if (badge.kind === "manual" && !note) redirect(errorRedirect(back, "Record how this was verified (note is required for manually verified badges)"));

  await adminDb.upsert("userBadges", `${uid}_${badgeId}`, {
    user_id: uid, badge_id: badgeId, awarded_by: admin.id, source: "manual", note, awarded_at: now(), revoked: false, revoked_by: null, revoked_at: null,
  });
  await audit(admin.id, "badge:assigned", "userBadges", `${uid}_${badgeId}`, { badge: badge.slug, note });
  await createNotification({ userId: uid, type: "role_changed", title: `You earned the “${badge.name}” badge`, message: badge.description || "", link: null });
  revalidatePath("/admin/users");
  revalidateContent("userBadges");
  redirect(back);
}

/** Revokes a badge. The record is kept (revoked) so an automatic badge is NOT re-granted on the next evaluation. */
export async function revokeBadgeAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const back = fromReturn(fd);
  const id = `${text(fd, "user_id")}_${text(fd, "badge_id")}`;
  if (!(await adminDb.get("userBadges", id))) redirect(errorRedirect(back, "Assignment not found"));
  await adminDb.update("userBadges", id, { revoked: true, revoked_by: admin.id, revoked_at: now() });
  await audit(admin.id, "badge:revoked", "userBadges", id);
  revalidatePath("/admin/users");
  revalidateContent("userBadges");
  redirect(back);
}

/** Re-runs the automatic rules for one user (e.g. after changing a threshold). */
export async function reevaluateBadgesAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const uid = text(fd, "user_id");
  const granted = await evaluateAutoBadges(uid);
  await audit(admin.id, "badge:reevaluated", "userBadges", uid, { granted });
  revalidatePath("/admin/users");
  redirect(fromReturn(fd));
}
