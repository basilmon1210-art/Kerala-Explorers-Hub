import type { Metadata } from "next";
import { Suspense } from "react";
import PageHero from "@/components/common/PageHero";
import DestinationCard from "@/components/destinations/DestinationCard";
import DestinationFilterBar from "@/components/destinations/DestinationFilterBar";
import EmptyState from "@/components/common/EmptyState";
import { destinationPhotos } from "@/lib/destination-photo";
import { fetchDestinations } from "@/services/destinationService";
import { fetchCategories, fetchDistricts } from "@/services/taxonomyService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Popular Destinations",
  description: "Explore the most visited and best-loved places across Kerala.",
};

interface PageProps {
  searchParams: Promise<{
    district?: string;
    category?: string;
    sort?: string;
  }>;
}

export default async function DestinationsPage({ searchParams }: PageProps) {
  const { district, category, sort } = await searchParams;

  const [destinations, districts, categories] = await Promise.all([
    fetchDestinations({
      placesOnly: true,
      districtSlug: district,
      categorySlug: category,
      sortBy: (sort as "rating" | "name" | "views") || "rating",
    }),
    fetchDistricts(),
    fetchCategories(),
  ]);

  return (
    <div>
      <PageHero
        crumb="Destinations"
        title="Popular Destinations"
        subtitle="Explore the most visited and best-loved places across Kerala"
        image={destinationPhotos["alleppey-houseboat-cruise"].src}
      />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <Suspense fallback={<div className="h-12 w-full animate-pulse rounded-2xl bg-sand-light/50" />}>
          <DestinationFilterBar
            districts={districts}
            categories={categories.filter(c => !["culinary", "arts-culture"].includes(c.slug))}
            activeDistrict={district}
            activeCategory={category}
            activeSort={sort}
            totalCount={destinations.length}
          />
        </Suspense>

        {destinations.length === 0 ? (
          <EmptyState
            title="No destinations match your filters"
            message="Try selecting a different district or category, or clear your active filters."
            actionLabel="Reset All Filters"
            actionHref="/destinations"
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {destinations.map((dest) => (
              <DestinationCard key={dest.id} destination={dest} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

