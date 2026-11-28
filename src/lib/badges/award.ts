import { adminDb } from "@/lib/firebase/firestore";
import { qualifyingBadges, type BadgeRule } from "@/lib/badges/defaults";
import { revalidateContent } from "@/lib/admin/helpers";

/** Counts of a user's APPROVED contributions. */
export async function contributionCounts(uid: string) {
  const [photos, stories] = await Promise.all([
    adminDb.count("destinationPhotos", { where: [["owner_uid", "==", uid], ["status", "==", "approved"]] }),
    adminDb.count("articles", { where: [["author_id", "==", uid], ["status", "==", "published"]] }),
  ]);
  return { approved_photos: photos, published_stories: stories };
}

/**
 * Grants every AUTO badge the user has earned (idempotent). Runs server-side after a photo is
 * approved or a story is published — users cannot trigger a grant for themselves with input.
 * Manual badges (Certified Local, Verified Explorer, Community Expert) are never auto-granted.
 */
export async function evaluateAutoBadges(uid: string): Promise<string[]> {
  const defs = await adminDb.list<{ id: string; kind: string; is_active: boolean; rule: BadgeRule | null }>("badges");
  const earned = qualifyingBadges(defs, await contributionCounts(uid));
  const granted: string[] = [];
  for (const badgeId of earned) {
    try {
      await adminDb.create("userBadges", {
        user_id: uid, badge_id: badgeId, awarded_by: "system", source: "auto", note: null, awarded_at: new Date().toISOString(),
      }, `${uid}_${badgeId}`);
      granted.push(badgeId);
    } catch (e) {
      if ((e as { status?: number }).status !== 409) throw e; // already has it
    }
  }
  if (granted.length) revalidateContent("userBadges");
  return granted;
}
