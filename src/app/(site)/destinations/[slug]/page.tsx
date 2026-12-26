
import { guideKind } from "@/lib/destinations/guide";
import CultureOverview from "@/components/destinations/CultureOverview";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import DestinationCard from "@/components/destinations/DestinationCard";
import DestinationActions from "@/components/destinations/DestinationActions";
import ViewTracker from "@/components/destinations/ViewTracker";
import DestinationComments from "@/components/destinations/comments/DestinationComments";
import SuggestionForm from "@/components/common/SuggestionForm";
import { destinationPhoto } from "@/lib/destination-photo";
import { mediaImage } from "@/lib/images";
import DestinationTabs from "@/components/destinations/DestinationTabs";
import DestinationOverview from "@/components/destinations/DestinationOverview";
import FoodOverview from "@/components/destinations/FoodOverview";
import { isValidCoord } from "@/lib/geo/nearby";
import {
  fetchDestinationBySlug,
  fetchDestinationGallery,
  fetchRelatedDestinations,
} from "@/services/destinationService";

// Rendered per request, like every other data page. A build-time prerender cannot know destinations created later from the admin
// panel, and rendering such a page on demand failed in production ("static to dynamic at runtime"), i.e. NEW destinations would
// have errored. Data still comes from the shared read cache, so this stays cheap.
export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DestinationDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const dest = await fetchDestinationBySlug(slug);
  if (!dest) notFound();

  const kind = guideKind(dest);
  const [gallery, relatedDestinations] = await Promise.all([
    fetchDestinationGallery(dest.id),
    fetchRelatedDestinations(dest.id, kind, dest.district_id, dest.category_id, 4),
  ]);

  const uploaded = dest.cover_image || dest.thumbnail;
  const photo = destinationPhoto(dest.slug, uploaded);
  const isFood = kind === "food";
  const hasCoordinates = isValidCoord(dest.latitude, dest.longitude);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": kind === "place" ? "TouristAttraction" : "Article",
    name: dest.name,
    description: dest.short_description || dest.description || "",
    address: kind === "place" ? dest.address || undefined : undefined,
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
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />

      {/* Destination Hero - Half Screen Height */}
      <section className="relative flex h-[50vh] min-h-[300px] max-h-[500px] items-end overflow-hidden bg-coffee text-white">
        <Image
          src={photo?.src ?? mediaImage(uploaded, dest.slug, 1600, 900)}
          alt={photo?.caption ?? dest.name}
          unoptimized={Boolean(photo)}
          style={photo ? { objectPosition: photo.position } : undefined}
          fill
          priority
          sizes="100vw"
          className={photo ? "object-cover" : "object-cover opacity-60"}
        />

        <div
          className={photo
            ? "absolute inset-0 bg-gradient-to-t from-deep-charcoal/95 via-deep-charcoal/50 to-transparent"
            : "absolute inset-0 bg-gradient-to-t from-coffee via-coffee/40 to-transparent"}
        />

        <div className="relative mx-auto w-full max-w-7xl px-4 py-8 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <nav aria-label="Breadcrumb" className="text-sm text-sand/80">
              {kind === "place" && dest.district && (
                <>
                  <Link href={`/districts/${dest.district.slug}`} className="hover:text-sand">
                    {dest.district.name}
                  </Link>
                  {" · "}
                </>
              )}
              <Link
                href={`/categories/${dest.category?.slug}`}
                className="hover:text-sand"
              >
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
              <span className="rounded-full bg-white/10 px-3 py-1">
                ✓ Verified
              </span>
            )}
          </div>
        </div>
      </section>

      {photo && (
        <p className="mx-auto w-full max-w-7xl px-4 pt-3 text-xs leading-relaxed text-deep-charcoal/80">
          {photo.caption} · <a className="underline" href={photo.source} target="_blank" rel="noopener noreferrer">{photo.author}</a>
          {" · "}<a className="underline" href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">{photo.license}</a>
        </p>
      )}

      {/* Destination Content */}
      <div className="mx-auto max-w-7xl px-4 py-10">
        {isFood ? (
          <FoodOverview dest={dest} gallery={gallery} />
        ) : kind === "culture" ? (
          <CultureOverview dest={dest} gallery={gallery} />
        ) : (
          <DestinationTabs
            slug={dest.slug}
            hasCoordinates={hasCoordinates}
            overview={
              <DestinationOverview dest={dest} gallery={gallery} />
            }
            overviewOnly={
              <div className="mt-12">
                <DestinationComments destinationId={dest.id} />
              </div>
            }
          />
        )}

        {kind === "culture" && (
          <div className="mt-12">
            <DestinationComments destinationId={dest.id} />
          </div>
        )}

        {/* Suggestion Form */}
        <section className="mt-10 rounded-2xl border border-sand-light/30 bg-sand-light/20 p-6">
          <h2 className="font-display text-xl font-bold text-kerala-green">
            Suggest Improvements
          </h2>

          <p className="mt-2 text-sm text-ink-soft">
            Share a correction or suggest something to add to this guide.
          </p>

          <div className="mt-4">
            <SuggestionForm
              suggestionType="destination"
              actionLabel="Suggest a change"
              entityId={dest.id}
              entityType="destination"
            />
          </div>
        </section>

        {/* Related Destinations */}
        {relatedDestinations.length > 0 && (
          <section className="mt-16 border-t border-sand-light pt-10">
            <h2 className="font-display text-2xl font-bold text-kerala-green">
              {isFood ? "More Kerala recipes" : kind === "culture" ? "More arts and heritage" : "Explore Nearby & Similar Destinations"}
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
