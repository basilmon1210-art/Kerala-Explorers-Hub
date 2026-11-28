/**
 * The six starting badges. They are written to Firestore by `npm run seed` or the admin
 * "Install default badges" button; after that they are ordinary, editable documents.
 * `kind: "manual"` badges can only be granted by an administrator (verification required);
 * `kind: "auto"` badges are earned when the rule's threshold of APPROVED contributions is met.
 */
export type BadgeRule = { type: "approved_photos" | "published_stories" | "contributions"; threshold: number };

export interface BadgeDef {
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: "green" | "spice" | "sand" | "blue";
  kind: "manual" | "auto";
  rule: BadgeRule | null;
  display_order: number;
}

export const DEFAULT_BADGES: BadgeDef[] = [
  { slug: "certified-local", name: "Certified Local", icon: "📍", color: "green", kind: "manual", rule: null, display_order: 1,
    description: "Verified local knowledge — confirmed by our team. Never granted just for choosing a district." },
  { slug: "verified-explorer", name: "Verified Explorer", icon: "✅", color: "blue", kind: "manual", rule: null, display_order: 2,
    description: "A verified contributor whose identity our team has confirmed." },
  { slug: "experienced-traveller", name: "Experienced Traveller", icon: "🧭", color: "sand", kind: "auto",
    rule: { type: "contributions", threshold: 5 }, display_order: 3,
    description: "Earned through meaningful approved travel contributions (photos and published stories)." },
  { slug: "trusted-contributor", name: "Trusted Contributor", icon: "🛡️", color: "green", kind: "auto",
    rule: { type: "contributions", threshold: 15 }, display_order: 4,
    description: "Consistently useful and accurate contributions across the community." },
  { slug: "photography-contributor", name: "Photography Contributor", icon: "📷", color: "spice", kind: "auto",
    rule: { type: "approved_photos", threshold: 3 }, display_order: 5,
    description: "Earned when approved destination photographs reach the threshold." },
  { slug: "community-expert", name: "Community Expert", icon: "🎓", color: "blue", kind: "manual", rule: null, display_order: 6,
    description: "Expertise recognised by an administrator." },
];

/** Pure: which auto badges does a user qualify for, given their approved-contribution counts? */
export function qualifyingBadges(
  badges: Array<{ id: string; kind: string; is_active: boolean; rule: BadgeRule | null }>,
  counts: { approved_photos: number; published_stories: number },
): string[] {
  const contributions = counts.approved_photos + counts.published_stories;
  const value = { approved_photos: counts.approved_photos, published_stories: counts.published_stories, contributions };
  return badges
    .filter((b) => b.kind === "auto" && b.is_active && b.rule && value[b.rule.type] >= Math.max(1, b.rule.threshold))
    .map((b) => b.id);
}
