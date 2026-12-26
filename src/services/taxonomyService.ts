import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { publicDb } from "@/lib/firebase/firestore";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import type { Category, District, Subcategory } from "@/types/entities";

/**
 * taxonomyService — districts, categories, subcategories (Firestore).
 * Public reads use the Firestore wrapper’s memory and optional KV cache.
 * Writes invalidate entries by collection. These are small
 * collections, so each is fetched whole and filtered/sorted in memory — that
 * needs no composite indexes and one cached request serves every page.
 */

const warn = (what: string, err: unknown) =>
  console.warn(`${what}:`, err instanceof Error ? err.message : err);

const allDistricts = cache(async (): Promise<District[]> => {
  if (!isFirebaseConfigured) return [];
  try {
    const rows = await publicDb.list<District>("districts");
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    unstable_rethrow(err);
    warn("fetchDistricts", err);
    return [];
  }
});

const allCategories = cache(async (): Promise<Category[]> => {
  if (!isFirebaseConfigured) return [];
  try {
    // Rules only expose active categories to the public.
    const rows = await publicDb.list<Category>("categories", { where: [["is_active", "==", true]] });
    return rows.sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name));
  } catch (err) {
    unstable_rethrow(err);
    warn("fetchCategories", err);
    return [];
  }
});

const allSubcategories = cache(async (): Promise<Subcategory[]> => {
  if (!isFirebaseConfigured) return [];
  try {
    const rows = await publicDb.list<Subcategory>("subcategories");
    return rows.sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name));
  } catch (err) {
    unstable_rethrow(err);
    warn("fetchSubcategories", err);
    return [];
  }
});

export async function fetchDistricts(limit?: number): Promise<District[]> {
  const rows = await allDistricts();
  return limit ? rows.slice(0, limit) : rows;
}

export async function fetchDistrictBySlug(slug: string): Promise<District | null> {
  return (await allDistricts()).find((d) => d.slug === slug) ?? null;
}

export async function fetchCategories(limit?: number): Promise<Category[]> {
  const rows = await allCategories();
  return limit ? rows.slice(0, limit) : rows;
}

export async function fetchCategoryBySlug(slug: string): Promise<Category | null> {
  return (await allCategories()).find((c) => c.slug === slug) ?? null;
}

export async function fetchSubcategoriesByCategory(categoryId: string): Promise<Subcategory[]> {
  return (await allSubcategories()).filter((s) => s.category_id === categoryId);
}

export async function fetchSubcategoryBySlug(
  slug: string,
): Promise<(Subcategory & { categories: Category | null }) | null> {
  const sub = (await allSubcategories()).find((s) => s.slug === slug);
  if (!sub) return null;
  const categories = (await allCategories()).find((c) => c.id === sub.category_id) ?? null;
  return { ...sub, categories };
}

/** Lookup maps used by destinationService to attach taxonomy names. */
export async function taxonomyMaps() {
  const [districts, categories, subcategories] = await Promise.all([
    allDistricts(),
    allCategories(),
    allSubcategories(),
  ]);
  return {
    districts: new Map(districts.map((d) => [d.id, d])),
    categories: new Map(categories.map((c) => [c.id, c])),
    subcategories: new Map(subcategories.map((s) => [s.id, s])),
  };
}

/**
 * Decision Tree, branch 1: "Only categories available in that district."
 * Distinct categories that have PUBLISHED destinations in the district.
 */
export async function fetchCategoriesInDistrict(districtId: string): Promise<Category[]> {
  const { fetchPublishedCards } = await import("@/services/destinationService");
  const [cards, categories] = await Promise.all([fetchPublishedCards(), allCategories()]);
  const ids = new Set(cards.filter((d) => d.district_id === districtId).map((d) => d.category_id));
  return categories.filter((c) => c.slug !== "culinary" && ids.has(c.id));
}
