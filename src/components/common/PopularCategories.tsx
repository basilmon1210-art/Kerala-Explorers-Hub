import { fetchPublishedCards } from "@/services/destinationService";
import { categoryCovers } from "@/lib/category-covers";
import Link from "next/link";
import PhotoTile from "@/components/common/PhotoTile";
import { mediaImage } from "@/lib/images";
import type { Category } from "@/types/entities";

interface PopularCategoriesProps {
  categories: Category[];
}

/** Popular categories section with destination counts. */
export default async function PopularCategories({ categories }: PopularCategoriesProps) {
  if (categories.length === 0) return null;
  const covers = categoryCovers(await fetchPublishedCards());

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Explore by Category
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Find your perfect travel experience
          </p>
        </div>
        <Link
          href="/categories"
          className="text-sm font-bold text-kerala-green hover:text-spice"
        >
          View all →
        </Link>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {categories.map((cat) => (
          <PhotoTile
            key={cat.id}
            href={`/categories/${cat.slug}`}
            title={cat.name}
            subtitle={cat.description ?? undefined}
            {...(covers.get(cat.id) ?? { image: mediaImage(cat.image, `category-${cat.slug}`, 640, 480) })}
          />
        ))}
      </div>
    </section>
  );
}
