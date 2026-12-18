import { unstable_rethrow } from "next/navigation";
import { adminDb, publicDb } from "@/lib/firebase/firestore";

export interface PublicBadge {
  id: string;
  name: string;
  icon: string;
  color: string;
  description: string;
  /** Rendered as the blue verification tick instead of a chip. */
  tick?: boolean;
}

type Db = typeof publicDb | typeof adminDb;
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/**
 * Badges for many users in ONE pass: the (small) active-badge list plus `userBadges` rows via
 * `in` queries of 30. Badge metadata is server-only. Return only public fields.
 * staff views pass `adminDb`.
 */
export async function badgesForUsers(uids: Array<string | null | undefined>, _db: Db = publicDb): Promise<Map<string, PublicBadge[]>> {
  const unique = [...new Set(uids.filter((x): x is string => Boolean(x)))];
  const out = new Map<string, PublicBadge[]>(unique.map((u) => [u, []]));
  if (!unique.length) return out;
  try {
    const [defs, grants] = await Promise.all([
      adminDb.list<Record<string, any>>("badges", { where: [["is_active", "==", true]] }),
      Promise.all(chunk(unique, 30).map((c) => adminDb.list<Record<string, any>>("userBadges", { where: [["user_id", "in", c]] }))),
    ]);
    const byId = new Map(defs.map((d) => [d.id, d]));
    for (const g of grants.flat()) {
      const d = byId.get(g.badge_id);
      if (!d || g.revoked || d.is_public === false) continue; // deactivated/deleted/hidden badge, or revoked by an administrator
      out.get(g.user_id)?.push({ id: d.id, name: d.name, icon: d.icon ?? "★", color: d.color ?? "green", description: d.description ?? "", tick: d.is_tick === true });
    }
    const order = new Map(defs.map((d) => [d.id, d.display_order ?? 99]));
    for (const list of out.values()) list.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  } catch (err) {
    unstable_rethrow(err);
    console.warn("badgesForUsers:", err instanceof Error ? err.message : err);
  }
  return out;
}
