import { adminDb } from "@/lib/firebase/firestore";
import type { Category, District, Subcategory } from "@/types/entities";

/** Dropdown data for admin forms (includes inactive categories). */
export async function adminLookups() {
  const [districts, categories, subcategories] = await Promise.all([
    adminDb.list<District>("districts", { select: ["name", "slug"] }),
    adminDb.list<Category>("categories", { select: ["name", "slug", "display_order", "is_active"] }),
    adminDb.list<Subcategory>("subcategories", { select: ["name", "category_id", "slug", "display_order"] }),
  ]);
  return {
    districts: districts.sort((a, b) => a.name.localeCompare(b.name)),
    categories: categories.sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name)),
    subcategories: subcategories.sort((a, b) => a.name.localeCompare(b.name)),
  };
}
