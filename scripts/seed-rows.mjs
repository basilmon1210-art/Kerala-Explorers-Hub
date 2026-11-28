import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSimpleInsert, parseValuesAlias } from "./lib-sql-seed.mjs";

const dir = fileURLToPath(new URL("../legacy/supabase-seed/", import.meta.url));
const read = (f) => readFileSync(join(dir, f), "utf8");
const now = new Date().toISOString();

/**
 * The three destination seed files use slightly different column layouts.
 * The central file stores coordinates as a JSON string (`geolocation`), seasons as an
 * array (`best_seasons`) and hours as `timing`; the SQL joined/cast them on insert —
 * we apply the same conversions here.
 */
function normalizeDestinationRow(r) {
  const out = { ...r };
  if (r.geolocation !== undefined) {
    const g = JSON.parse(r.geolocation);
    out.latitude = g.lat;
    out.longitude = g.lng;
  }
  if (r.best_seasons !== undefined) out.best_time = r.best_seasons.join(", ");
  if (r.timing !== undefined) out.opening_hours = r.timing;
  out.verified = r.is_verified ?? true;
  return out;
}

/** Builds Firestore-shaped docs ({collection, id, data}) from the old seed SQL. Ids = slugs (stable, idempotent). */
export function buildSeed() {
  const tax = read("00000000000002_seed_taxonomy.sql");
  const docs = [];

  const districts = parseSimpleInsert(tax, "districts");
  for (const d of districts) {
    docs.push({ collection: "districts", id: d.slug, data: {
      hero_image: null, banner_image: null, history: null, culture: null, weather: null, nearest_railway: null,
      ...d, created_at: now,
    }});
  }

  const categories = parseSimpleInsert(tax, "categories");
  for (const c of categories) {
    docs.push({ collection: "categories", id: c.slug, data: { image: null, ...c, created_at: now, updated_at: now } });
  }

  const subs = parseValuesAlias(tax.slice(tax.search(/insert\s+into\s+public\.subcategories/i)));
  const catSlugs = new Set(categories.map((c) => c.slug));
  for (const s of subs) {
    const parent = s.category_slug ?? s.category;
    if (!catSlugs.has(parent)) throw new Error(`Subcategory ${s.slug}: unknown category ${parent}`);
    docs.push({ collection: "subcategories", id: s.slug, data: {
      name: s.name, slug: s.slug, category_id: parent, description: null, image: null,
      display_order: s.display_order, created_at: now,
    }});
  }
  const subSlugs = new Set(subs.map((s) => s.slug));
  const districtSlugs = new Set(districts.map((d) => d.slug));

  for (const f of ["00000000000003_seed_destinations_south.sql", "00000000000004_seed_destinations_central.sql", "00000000000005_seed_destinations_north.sql"]) {
    for (const raw of parseValuesAlias(read(f))) {
      const r = normalizeDestinationRow(raw);
      if (!catSlugs.has(r.category_slug)) throw new Error(`${r.slug}: unknown category ${r.category_slug}`);
      if (!districtSlugs.has(r.district_slug)) throw new Error(`${r.slug}: unknown district ${r.district_slug}`);
      docs.push({ collection: "destinations", id: r.slug, data: {
        name: r.name, slug: r.slug,
        category_id: r.category_slug,
        subcategory_id: subSlugs.has(r.subcategory_slug) ? r.subcategory_slug : null,
        sub_subcategory_id: null,
        district_id: r.district_slug,
        // Seed content is all real PLACES; admin can switch any record to "food".
        content_type: "destination",
        latitude: r.latitude, longitude: r.longitude, address: r.address,
        short_description: null, description: r.description, history: r.history,
        best_time: r.best_time, opening_hours: r.opening_hours,
        // Seed fee text is kept verbatim as a legacy fee; admins can confirm it as free/paid.
        entry_fee: r.entry_fee, entry_fee_type: /^free$/i.test(String(r.entry_fee ?? "").trim()) ? "free" : "unconfirmed",
        entry_fee_amount: null,
        things_to_do: [], ingredients: [], preparation: null, origin: null,
        tips: r.tips ?? [], tags: r.tags ?? [],
        google_maps: null, parking: null, nearest_airport: null, nearest_railway: null, video: null,
        thumbnail: null, cover_image: null,
        rating: 0, review_count: 0, view_count: 0, featured: false, verified: r.verified, status: "published",
        created_at: now, updated_at: now,
      }});
    }
  }
  return docs;
}
