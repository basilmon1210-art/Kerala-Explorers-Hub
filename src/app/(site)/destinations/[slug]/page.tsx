import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import DestinationCard from "@/components/destinations/DestinationCard";
import DestinationActions from "@/components/destinations/DestinationActions";
import ViewTracker from "@/components/destinations/ViewTracker";
import DestinationComments from "@/components/destinations/comments/DestinationComments";
import SuggestionForm from "@/components/common/SuggestionForm";
import { mediaImage } from "@/lib/images";
import DestinationTabs from "@/components/destinations/DestinationTabs";
import DestinationOverview from "@/components/destinations/DestinationOverview";
import FoodOverview from "@/components/destinations/FoodOverview";
import { isValidCoord } from "@/lib/geo/nearby";
import {
  fetchDestinationBySlug,
  fetchDestinationGallery,
  fetchDestinationSlugs,
  fetchRelatedDestinations,
} from "@/services/destinationService";

// This page used to be force-dynamic, which meant Next skipped all caching
// and re-ran every query below from scratch on *every single click* through
// from a card — the actual cause of "the page takes a long time to load
// after clicking a card". Destination content barely changes minute to
// minute, so it's safe to cache the rendered page and refresh it in the
// background instead.
export const revalidate = 3600;

// Pre-render every published destination at build time so even the FIRST
// visit to a page is served instantly from cache. Slugs not known at build
// (newly added later) are still rendered on demand, then cached.
export async function generateStaticParams() {
  const slugs = await fetchDestinationSlugs();
  return slugs.map((slug) => ({ slug }));
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DestinationDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const dest = await fetchDestinationBySlug(slug);
  if (!dest) notFound();

  // View counting happens in the browser (<ViewTracker/>), because this page
  // is cached and no server code runs per visit.

  const [gallery, relatedDestinations] = await Promise.all([
    fetchDestinationGallery(dest.id),
    fetchRelatedDestinations(dest.id, dest.district_id, dest.category_id, 4),
  ]);

  // Explicit content-type field decides the layout (never keyword matching).
  const isFood = dest.content_type === "food";
  const hasCoordinates = isValidCoord(dest.latitude, dest.longitude);

  // TouristAttraction JSON-LD schema
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": isFood ? "Thing" : "TouristAttraction",
    name: dest.name,
    description: dest.short_description || dest.description || "",
    address: dest.address || undefined,
    aggregateRating:
      dest.rating > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: dest.rating,
            reviewCount: dest.review_count || 1,
          }
        : undefined,
  };

  return (
    <article>
      <ViewTracker destinationId={dest.id} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      {/* Banner */}
      <section className="hero-h relative flex items-end overflow-hidden bg-coffee text-white">
        <Image
          src={mediaImage(dest.cover_image ?? dest.thumbnail, dest.slug, 1600, 900)}
          alt={dest.name}
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-60"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-coffee via-coffee/40 to-transparent" />
        <div className="relative mx-auto w-full max-w-7xl px-4 py-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <nav aria-label="Breadcrumb" className="text-sm text-sand/80">
              <Link href={`/districts/${dest.district?.slug}`} className="hover:text-sand">
                {dest.district?.name}
              </Link>
              {" · "}
              <Link href={`/categories/${dest.category?.slug}`} className="hover:text-sand">
                {dest.category?.name}
              </Link>
            </nav>
            <DestinationActions
              destinationId={dest.id}
              destinationName={dest.name}
              destinationSlug={dest.slug}
            />
          </div>

          <h1 className="mt-3 font-display text-3xl font-semibold sm:text-5xl">
            {dest.name}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            {dest.rating > 0 && (
              <span className="rounded-full bg-spice px-3 py-1 font-bold">
                ★ {dest.rating.toFixed(1)}
              </span>
            )}
            {dest.verified && (
              <span className="rounded-full bg-white/10 px-3 py-1">✓ Verified</span>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10">
        {isFood ? (
          // Food dish: Overview only — no Hotels / Restaurants tabs.
          <FoodOverview dest={dest} gallery={gallery} />
        ) : (
          <DestinationTabs
            slug={dest.slug}
            hasCoordinates={hasCoordinates}
            overview={<DestinationOverview dest={dest} gallery={gallery} />}
            // Comments live INSIDE the Overview tab only (never on food pages).
            overviewOnly={<div className="mt-12"><DestinationComments destinationId={dest.id} /></div>}
          />
        )}

        {/* Suggestion Form */}
        <section className="mt-10 rounded-2xl border border-sand-light/30 bg-sand-light/20 p-6">
          <h2 className="font-display text-xl font-bold text-kerala-green">Suggest Improvements</h2>
          <p className="mt-2 text-sm text-ink-soft">
            Help us improve this destination by submitting suggestions for updates, corrections, or additional information.
          </p>
          <div className="mt-4">
            <SuggestionForm
              suggestionType="destination"
              entityId={dest.id}
              entityType="destination"
            />
          </div>
        </section>

        {/* Destination Comments System */}
        {/* Related Destinations */}
        {relatedDestinations.length > 0 && (
          <section className="mt-16 border-t border-sand-light pt-10">
            <h2 className="font-display text-2xl font-bold text-kerala-green">
              Explore Nearby &amp; Similar Destinations
            </h2>
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {relatedDestinations.map((rel) => (
                <DestinationCard key={rel.id} destination={rel} />
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}

