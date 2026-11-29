"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Category, District } from "@/types/entities";

interface DestinationFilterBarProps {
  districts: Pick<District, "id" | "name" | "slug">[];
  categories: Pick<Category, "id" | "name" | "slug" | "icon">[];
  activeDistrict?: string;
  activeCategory?: string;
  activeSort?: string;
  totalCount: number;
}

export default function DestinationFilterBar({
  districts,
  categories,
  activeDistrict = "",
  activeCategory = "",
  activeSort = "rating",
  totalCount,
}: DestinationFilterBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    router.push(`${pathname}?${params.toString()}`);
  };

  const clearAllFilters = () => {
    router.push(pathname);
  };

  const activeDistrictName = districts.find((d) => d.slug === activeDistrict)?.name;
  const activeCategoryName = categories.find((c) => c.slug === activeCategory)?.name;

  return (
    <div className="mb-8 rounded-2xl bg-white p-4 shadow-sm border border-sand-light sm:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        {/* Counter */}
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-kerala-green">
            Filter & Sort
          </span>
          <p className="mt-0.5 text-sm text-ink-soft">
            Showing <strong className="font-semibold text-ink">{totalCount}</strong> destinations
          </p>
        </div>

        {/* Dropdowns */}
        <div className="flex flex-wrap items-center gap-3">
          {/* District Dropdown */}
          <select
            aria-label="Filter by District"
            value={activeDistrict}
            onChange={(e) => updateParam("district", e.target.value)}
            className="rounded-xl border border-sand bg-canvas px-3 py-2 text-sm text-ink outline-none transition-colors hover:border-kerala-green focus:border-kerala-green"
          >
            <option value="">All Districts ({districts.length})</option>
            {districts.map((dist) => (
              <option key={dist.id} value={dist.slug}>
                {dist.name}
              </option>
            ))}
          </select>

          {/* Category Dropdown */}
          <select
            aria-label="Filter by Category"
            value={activeCategory}
            onChange={(e) => updateParam("category", e.target.value)}
            className="rounded-xl border border-sand bg-canvas px-3 py-2 text-sm text-ink outline-none transition-colors hover:border-kerala-green focus:border-kerala-green"
          >
            <option value="">All Categories ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>

          {/* Sort Select */}
          <select
            aria-label="Sort destinations"
            value={activeSort}
            onChange={(e) => updateParam("sort", e.target.value)}
            className="rounded-xl border border-sand bg-canvas px-3 py-2 text-sm font-medium text-kerala-green outline-none transition-colors hover:border-kerala-green focus:border-kerala-green"
          >
            <option value="rating">★ Highest Rated</option>
            <option value="name">Name (A-Z)</option>
            <option value="views">Most Viewed</option>
          </select>
        </div>
      </div>

      {/* Active Filter Chips */}
      {(activeDistrict || activeCategory) && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sand-light pt-3">
          <span className="text-xs text-ink-soft">Active filters:</span>

          {activeDistrict && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sand-light px-3 py-1 text-xs font-semibold text-kerala-green">
              District: {activeDistrictName}
              <button
                type="button"
                aria-label={`Remove ${activeDistrictName} filter`}
                onClick={() => updateParam("district", "")}
                className="ml-1 text-spice hover:text-spice-dark"
              >
                ×
              </button>
            </span>
          )}

          {activeCategory && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sand-light px-3 py-1 text-xs font-semibold text-kerala-green">
              Category: {activeCategoryName}
              <button
                type="button"
                aria-label={`Remove ${activeCategoryName} filter`}
                onClick={() => updateParam("category", "")}
                className="ml-1 text-spice hover:text-spice-dark"
              >
                ×
              </button>
            </span>
          )}

          <button
            type="button"
            onClick={clearAllFilters}
            className="text-xs font-semibold text-spice underline hover:text-spice-dark"
          >
            Clear All
          </button>
        </div>
      )}
    </div>
  );
}
