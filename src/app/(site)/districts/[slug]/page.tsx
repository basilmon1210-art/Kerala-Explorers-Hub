import Link from "next/link";
import { notFound } from "next/navigation";
import PageHero from "@/components/common/PageHero";
import PhotoTile from "@/components/common/PhotoTile";
import DestinationCard from "@/components/destinations/DestinationCard";
import EmptyState from "@/components/common/EmptyState";
import LoadingSkeleton from "@/components/common/LoadingSkeleton";
import SuggestionForm from "@/components/common/SuggestionForm";
import { mediaImage } from "@/lib/images";
import { fetchDestinations, fetchFeaturedDestinations } from "@/services/destinationService";
import {
  fetchCategoriesInDistrict,
  fetchDistrictBySlug,
  fetchDistricts,
} from "@/services/taxonomyService";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ category?: string; sort?: string }>;
}

/**
 * Decision Tree branch 1:
 * District → only categories available in that district → destinations.
 */
export default async function DistrictDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { category: activeCategorySlug, sort } = await searchParams;

  const district = await fetchDistrictBySlug(slug);
  if (!district) notFound();

  const [allDistricts, categories, featuredDestinations] = await Promise.all([
    fetchDistricts(),
    fetchCategoriesInDistrict(district.id),
    fetchFeaturedDestinations(3),
  ]);

  const activeCategory = categories.find((c) => c.slug === activeCategorySlug);

  // Sort destinations based on query param
  let destinations = await fetchDestinations({
    districtId: district.id,
    categoryId: activeCategory?.id,
    limit: 50,
  });

  if (sort === "rating") {
    destinations.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else if (sort === "name") {
    destinations.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === "views") {
    destinations.sort((a, b) => (b.view_count || 0) - (a.view_count || 0));
  }

  // Filter featured destinations to this district
  const districtFeatured = featuredDestinations.filter(
    (d) => d.content_type !== "food" && d.district_id === district.id,
  );

  // Get nearby districts (exclude current, take first 3)
  const nearbyDistricts = allDistricts
    .filter((d) => d.id !== district.id)
    .slice(0, 3);

  return (
    <div>
      <PageHero
        crumb={`Districts · ${district.name}`}
        title={district.name}
        subtitle={district.description ?? undefined}
        image={mediaImage(district.hero_image, `district-${district.slug}`, 1600, 600)}
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {/* Quick stats */}
        <div className="mb-6 flex flex-wrap gap-4">
          {district.best_season && (
            <span className="inline-flex items-center rounded-full bg-sand-light px-4 py-1.5 text-sm text-kerala-green">
              Best season: <strong className="ml-1">{district.best_season}</strong>
            </span>
          )}
          <span className="inline-flex items-center rounded-full bg-sand-light px-4 py-1.5 text-sm text-kerala-green">
            <strong className="mr-1">{destinations.length}</strong> destinations
          </span>
          {districtFeatured.length > 0 && (
            <span className="inline-flex items-center rounded-full bg-spice/10 px-4 py-1.5 text-sm text-spice">
              <strong className="mr-1">{districtFeatured.length}</strong> featured
            </span>
          )}
        </div>

        {/* Featured destinations in this district */}
        {districtFeatured.length > 0 && (
          <section className="mb-10">
            <h2 className="font-display text-xl font-semibold text-ink">
              Featured in {district.name}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {districtFeatured.map((dest) => (
                <DestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          </section>
        )}

        {/* Category filter — only what this district offers */}
        <div className="mb-6 flex flex-wrap gap-2">
          <Link
            href={`/districts/${district.slug}`}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              !activeCategory
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            All
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/districts/${district.slug}?category=${cat.slug}`}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                activeCategory?.id === cat.id
                  ? "bg-kerala-green text-white"
                  : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
              }`}
            >
              {cat.name}
            </Link>
          ))}
        </div>

        {/* Sort options */}
        <div className="mb-6 flex items-center gap-2">
          <span className="text-sm text-ink-soft">Sort by:</span>
          <Link
            href={`/districts/${district.slug}${activeCategory ? `?category=${activeCategory.slug}` : ""}`}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              !sort
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            Default
          </Link>
          <Link
            href={`/districts/${district.slug}${activeCategory ? `?category=${activeCategory.slug}&sort=rating` : "?sort=rating"}`}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              sort === "rating"
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            Rating
          </Link>
          <Link
            href={`/districts/${district.slug}${activeCategory ? `?category=${activeCategory.slug}&sort=name` : "?sort=name"}`}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              sort === "name"
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            Name
          </Link>
          <Link
            href={`/districts/${district.slug}${activeCategory ? `?category=${activeCategory.slug}&sort=views` : "?sort=views"}`}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              sort === "views"
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            Popular
          </Link>
        </div>

        {/* Destinations grid */}
        <div className="mt-8">
          {destinations.length === 0 ? (
            <EmptyState
              title="Nothing here yet"
              message="Destinations for this filter are coming soon."
            />
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {destinations.map((dest) => (
                <DestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          )}
        </div>

        {/* Suggestion Form */}
        <section className="mt-16 rounded-2xl border border-sand-light/30 bg-sand-light/20 p-6">
          <h2 className="font-display text-xl font-bold text-kerala-green">Suggest New Destinations</h2>
          <p className="mt-2 text-sm text-ink-soft">
            Know a great destination in {district.name}? Submit a suggestion to help us grow our database.
          </p>
          <div className="mt-4">
            <SuggestionForm
              suggestionType="destination"
              entityId={district.id}
              entityType="district"
            />
          </div>
        </section>

        {/* Nearby districts */}
        {nearbyDistricts.length > 0 && (
          <section className="mt-16 border-t border-ink/10 pt-10">
            <h2 className="font-display text-xl font-semibold text-ink">
              Explore Nearby Districts
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {nearbyDistricts.map((d) => (
                <PhotoTile
                  key={d.id}
                  href={`/districts/${d.slug}`}
                  title={d.name}
                  image={mediaImage(d.hero_image, `district-${d.slug}`, 640, 480)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
