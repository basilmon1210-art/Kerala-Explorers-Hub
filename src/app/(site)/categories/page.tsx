import { categoryCovers } from "@/lib/category-covers";
import type { Metadata } from "next";
import PageHero from "@/components/common/PageHero";
import PhotoTile from "@/components/common/PhotoTile";
import EmptyState from "@/components/common/EmptyState";
import { mediaImage, tileImage } from "@/lib/images";
import { fetchCategories } from "@/services/taxonomyService";
import { fetchDestinationCountsByCategory, fetchPublishedCards } from "@/services/destinationService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discover Kerala",
  description:
    "Explore diverse categories of tourism experiences across God's Own Country.",
};

export default async function CategoriesPage() {
  const [categories, destinationCounts, cards] = await Promise.all([
    fetchCategories(),
    fetchDestinationCountsByCategory(),
    fetchPublishedCards(),
  ]);
  const covers = categoryCovers(cards);

  return (
    <div>
      <PageHero
        crumb="Discover"
        title="Discover Kerala"
        subtitle="Explore diverse categories of tourism experiences across God's Own Country"
        image={tileImage("kerala-discover", 1600, 600)}
      />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        {categories.length === 0 ? (
          <EmptyState
            title="No categories found"
            message="Categories will appear here once the database is configured."
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {categories.map((cat) => (
              <PhotoTile
                key={cat.id}
                href={`/categories/${cat.slug}`}
                title={cat.name}
                subtitle={
                  destinationCounts[cat.id]
                    ? `${destinationCounts[cat.id]} ${cat.slug === "culinary" ? "recipes" : cat.slug === "arts-culture" ? "cultural guides" : "destinations"}`
                    : cat.description ?? undefined
                }
                {...(covers.get(cat.id) ?? { image: mediaImage(cat.image, `category-${cat.slug}`, 640, 480) })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
