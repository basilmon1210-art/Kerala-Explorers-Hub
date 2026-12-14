/**
 * Placeholder photography for demo mode.
 *
 * Previously this hit loremflickr.com, which does a *live* per-request
 * search-and-redirect through Flickr — no CDN cache, no fixed image, and
 * frequently multi-second (or failed) responses. That was the main reason
 * the site felt slow: every card on every page was waiting on that one
 * external redirect service.
 *
 * This version instead:
 *  1. Matches the seed/keywords against a small curated set of real,
 *     freely-licensed Kerala photos served straight off Unsplash's CDN
 *     (images.unsplash.com — a static, edge-cached image host, not a
 *     live search API), so the hero, featured tiles, and well-known
 *     categories show an actually-relevant photo.
 *  2. Falls back to Picsum Photos (picsum.photos/seed/...), a fast static
 *     placeholder CDN, for everything else — still real photography,
 *     always resolves, deterministic per seed so a given destination
 *     keeps the same image across renders/visits.
 *
 * Swap in real Firebase Storage media URLs whenever they exist —
 * see imageService.ts for uploads.
 */

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

// Curated, freely-licensed (Unsplash License) Kerala photos, keyed by theme.
const CURATED: Record<string, string> = {
  backwaters: "1563279036-8ae92c62ca4f", // houseboat, Kerala backwaters
  hills: "1650884986695-d1e5cf90610f", // Munnar tea plantations at sunrise
  beach: "1677216713977-50421d083abf", // Varkala beach, aerial
  waterfall: "1646733504457-2aedb057247b", // Athirappilly falls
  wildlife: "1590770758014-542059d26578", // Kerala elephant
  heritage: "1671790984982-6aeb0ac329a0", // Fort Kochi / Mattancherry street
};

// Keyword → curated theme. Checked against the lowercased seed + keywords.
const THEME_RULES: Array<[RegExp, keyof typeof CURATED]> = [
  [/backwater|houseboat|alleppey|alappuzha|kumarakom|kuttanad|punnamada|vembanad/, "backwaters"],
  [/munnar|tea|hill-station|hillstation|wayanad|vagamon|ponmudi|nelliyampathy/, "hills"],
  [/beach|kovalam|varkala|marari|kappad|bekal|cherai|payyambalam/, "beach"],
  [/waterfall|athirappilly|athirapally|vazhachal|palaruvi|thommankuthu/, "waterfall"],
  [/wildlife|elephant|periyar|thekkady|sanctuary|national-park|silent-valley/, "wildlife"],
  [/fort|kochi|cochin|heritage|palace|museum|church|synagogue|temple|kathakali|festival|pooram|culture/, "heritage"],
];

function themeFor(text: string): keyof typeof CURATED | null {
  for (const [pattern, theme] of THEME_RULES) {
    if (pattern.test(text)) return theme;
  }
  return null;
}

export function tileImage(
  seed: string,
  w = 800,
  h = 600,
  keywords = "kerala,india,nature",
): string {
  const haystack = `${seed} ${keywords}`.toLowerCase();
  const theme = themeFor(haystack);

  if (theme) {
    const photoId = CURATED[theme];
    return `https://images.unsplash.com/photo-${photoId}?auto=format&fit=crop&w=${w}&h=${h}&q=80`;
  }

  // Deterministic fallback so the same seed always gets the same photo.
  return `https://picsum.photos/seed/${hash(seed)}/${w}/${h}`;
}

/**
 * An admin/author-uploaded image URL when one exists, otherwise the existing
 * placeholder photo for that seed — so uploads take effect everywhere without
 * changing the current look for content that has none yet.
 */
export function mediaImage(
  url: string | null | undefined,
  seed: string,
  w = 800,
  h = 600,
  keywords?: string,
): string {
  return url || tileImage(seed, w, h, keywords);
}
