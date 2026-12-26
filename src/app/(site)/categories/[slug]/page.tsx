import Link from "next/link";
import { notFound } from "next/navigation";
import PageHero from "@/components/common/PageHero";
import DestinationCard from "@/components/destinations/DestinationCard";
import EmptyState from "@/components/common/EmptyState";
import { categoryCovers } from "@/lib/category-covers";
import SuggestionForm from "@/components/common/SuggestionForm";
import { mediaImage } from "@/lib/images";
import { fetchDestinations, fetchFeaturedDestinations } from "@/services/destinationService";
import {
  fetchCategoryBySlug,
  fetchSubcategoriesByCategory,
  fetchDistricts,
} from "@/services/taxonomyService";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sub?: string; district?: string; sort?: string }>;
}

/**
 * Decision Tree branch 2:
 * Category → all its subcategories → destinations from every district.
 */
export default async function CategoryDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { sub: activeSubSlug, district: activeDistrictSlug, sort } = await searchParams;

  const category = await fetchCategoryBySlug(slug);
  if (!category) notFound();

  const [subcategories, allDistricts, featuredDestinations] = await Promise.all([
    fetchSubcategoriesByCategory(category.id),
    fetchDistricts(),
    fetchFeaturedDestinations(3),
  ]);

  const activeSub = subcategories.find((s) => s.slug === activeSubSlug);
  const food = category.slug === "culinary";
  const label = food ? "recipes" : category.slug === "arts-culture" ? "cultural guides" : "destinations";
  const culture = category.slug === "arts-culture";
  const activeDistrict = food ? undefined : allDistricts.find((d) => d.slug === activeDistrictSlug);

  // Sort destinations based on query param
  let destinations = await fetchDestinations({
    categoryId: category.id,
    subcategoryId: activeSub?.id,
    districtId: activeDistrict?.id,
    limit: 50,
  });

  if (sort === "rating") {
    destinations.sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else if (sort === "name") {
    destinations.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === "views") {
    destinations.sort((a, b) => (b.view_count || 0) - (a.view_count || 0));
  }

  // Filter featured destinations to this category
  const categoryFeatured = featuredDestinations.filter(
    (d) => d.category_id === category.id,
  );

  return (
    <div>
      <PageHero
        crumb={`Discover · ${category.name}`}
        title={category.name}
        subtitle={food ? "Cook Kerala favourites with measured ingredients and step-by-step recipes" :
          culture ? "Explore Kerala’s performing arts, craft traditions and heritage" : category.description ?? undefined}
        image={((food || culture) && categoryCovers(destinations).get(category.id)?.image) || mediaImage(category.image, `category-${category.slug}`, 1600, 600)}
      />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        {/* Quick stats */}
        <div className="mb-6 flex flex-wrap gap-4">
          <span className="inline-flex items-center rounded-full bg-sand-light px-4 py-1.5 text-sm text-kerala-green">
            <strong className="mr-1">{destinations.length}</strong> {label}
          </span>
          {categoryFeatured.length > 0 && (
            <span className="inline-flex items-center rounded-full bg-spice/10 px-4 py-1.5 text-sm text-spice">
              <strong className="mr-1">{categoryFeatured.length}</strong> featured
            </span>
          )}
        </div>

        {/* Featured destinations in this category */}
        {categoryFeatured.length > 0 && (
          <section className="mb-10">
            <h2 className="font-display text-xl font-semibold text-ink">
              Featured in {category.name}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {categoryFeatured.map((dest) => (
                <DestinationCard key={dest.id} destination={dest} />
              ))}
            </div>
          </section>
        )}

        {/* Subcategory filter */}
        {subcategories.length > 0 && (
          <div className="mb-6 flex flex-wrap gap-2">
            <Link
              href={`/categories/${category.slug}${activeDistrict ? `?district=${activeDistrict.slug}` : ""}`}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                !activeSub
                  ? "bg-kerala-green text-white"
                  : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
              }`}
            >
              All
            </Link>
            {subcategories.map((sub) => (
              <Link
                key={sub.id}
                href={`/categories/${category.slug}?sub=${sub.slug}${activeDistrict ? `&district=${activeDistrict.slug}` : ""}`}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  activeSub?.id === sub.id
                    ? "bg-kerala-green text-white"
                    : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
                }`}
              >
                {sub.name}
              </Link>
            ))}
          </div>
        )}

        {/* District filter */}
        {!food && <div className="mb-6 flex flex-wrap gap-2">
          <Link
            href={`/categories/${category.slug}${activeSub ? `?sub=${activeSub.slug}` : ""}`}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              !activeDistrict
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            All Districts
          </Link>
          {allDistricts.map((district) => (
            <Link
              key={district.id}
              href={`/categories/${category.slug}${activeSub ? `?sub=${activeSub.slug}&` : "?"}district=${district.slug}`}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                activeDistrict?.id === district.id
                  ? "bg-kerala-green text-white"
                  : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
              }`}
            >
              {district.name}
            </Link>
          ))}
        </div>}

        {/* Sort options */}
        <div className="mb-6 flex items-center gap-2">
          <span className="text-sm text-ink-soft">Sort by:</span>
          <Link
            href={`/categories/${category.slug}${activeSub ? `?sub=${activeSub.slug}` : ""}${activeDistrict ? `&district=${activeDistrict.slug}` : ""}`}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              !sort
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            Default
          </Link>
          <Link
            href={`/categories/${category.slug}${activeSub ? `?sub=${activeSub.slug}` : ""}${activeDistrict ? `&district=${activeDistrict.slug}` : ""}&sort=rating`}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              sort === "rating"
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            Rating
          </Link>
          <Link
            href={`/categories/${category.slug}${activeSub ? `?sub=${activeSub.slug}` : ""}${activeDistrict ? `&district=${activeDistrict.slug}` : ""}&sort=name`}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              sort === "name"
                ? "bg-kerala-green text-white"
                : "bg-white text-kerala-green shadow-sm hover:bg-sand-light"
            }`}
          >
            Name
          </Link>
          <Link
            href={`/categories/${category.slug}${activeSub ? `?sub=${activeSub.slug}` : ""}${activeDistrict ? `&district=${activeDistrict.slug}` : ""}&sort=views`}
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
              message="Entries for this filter are coming soon."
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
          <h2 className="font-display text-xl font-bold text-kerala-green">Suggest an addition</h2>
          <p className="mt-2 text-sm text-ink-soft">
            What else should we include in {category.name}?
          </p>
          <div className="mt-4">
            <SuggestionForm
              suggestionType="destination"
              actionLabel={food ? "Suggest a recipe" : culture ? "Suggest a cultural guide" : undefined}
              entityId={category.id}
              entityType="category"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
