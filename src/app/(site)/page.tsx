import Image from "next/image";
import Link from "next/link";
import PhotoTile from "@/components/common/PhotoTile";
import ScrollReveal from "@/components/common/ScrollReveal";
import SetupNotice from "@/components/common/SetupNotice";
import LoadingSkeleton from "@/components/common/LoadingSkeleton";
import FeaturedDestinations from "@/components/common/FeaturedDestinations";
import PopularCategories from "@/components/common/PopularCategories";
import DistrictHighlights from "@/components/common/DistrictHighlights";
import { mediaImage, tileImage } from "@/lib/images";
import { fetchDestinations, fetchFeaturedDestinations } from "@/services/destinationService";
import { fetchCategories, fetchDistricts } from "@/services/taxonomyService";
import { fetchFeaturedStories } from "@/services/storyService";
import { fetchHomeEvents } from "@/services/eventService";
import FeaturedStories from "@/components/common/FeaturedStories";
import EventsCarousel from "@/components/common/EventsCarousel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  // All independent: one parallel round-trip. Stories and events never throw (they resolve to [] on failure).
  const [featured, trending, categories, districts, stories, events] = await Promise.all([
    fetchFeaturedDestinations(4),
    fetchDestinations({ limit: 8 }),
    fetchCategories(8),
    fetchDistricts(4),
    fetchFeaturedStories(8),
    fetchHomeEvents(8),
  ]);

  return (
    <>
      {/* Hero */}
      <section className="hero-h relative flex items-center justify-center overflow-hidden bg-coffee text-center">
        <Image
          src={tileImage("kerala-hero", 1600, 900, "backwaters")}
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-coffee/85 via-coffee/50 to-coffee/95" />
        {/* Soft floating color blobs for depth, pure CSS */}
        <div className="animate-float absolute -left-20 top-10 h-64 w-64 rounded-full bg-kerala-green/30 blur-3xl" />
        <div className="animate-float absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-spice/20 blur-3xl [animation-delay:-3s]" />

        <div className="relative mx-auto max-w-3xl px-4 py-24">
          <p className="glass mx-auto inline-block rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-[0.25em] text-sand">
            ✨ God&apos;s Own Country awaits
          </p>
          <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
            Explore the Magic of <span className="text-gradient">Kerala</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-sm text-white/75 sm:text-base">
            From beach paradises to misty mountains, discover unmatched beauty
            across every district of God&apos;s Own Country.
          </p>

          <form
            action="/search"
            className="mx-auto mt-8 flex max-w-xl items-center gap-2 rounded-full bg-white p-1.5 shadow-lg"
          >
            <input
              type="search"
              name="q"
              placeholder="Search destinations, districts, categories…"
              className="w-full bg-transparent px-4 py-2 text-sm text-ink outline-none placeholder:text-ink-soft/60"
            />
            <button
              type="submit"
              className="glow-hover shrink-0 rounded-full bg-kerala-green px-6 py-2.5 text-sm font-bold text-white"
            >
              Search
            </button>
          </form>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/categories"
              className="glow-hover rounded-full bg-spice px-6 py-2.5 text-sm font-bold text-white"
            >
              Start Exploring
            </Link>
            <Link
              href="/districts"
              className="rounded-full border border-white/30 px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              14 Districts
            </Link>
          </div>
        </div>
      </section>

      {/* Featured Destinations */}
      {featured.length > 0 && (
        <ScrollReveal>
          <FeaturedDestinations destinations={featured} />
        </ScrollReveal>
      )}

      {/* What's New in Kerala (events) */}
      <ScrollReveal>
        <EventsCarousel
          events={events}
          heading="What's New in Kerala"
          subheading="Festivals, celebrations and happenings across God's Own Country"
          emptyText="No upcoming events right now. Please check back soon."
        />
      </ScrollReveal>

      {/* Featured Stories */}
      {stories.length > 0 && (
        <ScrollReveal>
          <FeaturedStories stories={stories} heading="Featured Stories" subheading="Travel experiences from our community of explorers" />
        </ScrollReveal>
      )}

      {/* Trending Destinations */}
      <ScrollReveal>
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                Trending Destinations
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                The most popular places travellers are exploring right now
              </p>
            </div>
            <Link
              href="/destinations"
              className="text-sm font-bold text-kerala-green hover:text-spice"
            >
              View all →
            </Link>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {trending.length === 0 ? (
              <LoadingSkeleton count={8} tall />
            ) : (
              trending.map((dest, i) => (
                <PhotoTile
                  key={dest.id}
                  href={`/destinations/${dest.slug}`}
                  title={dest.name}
                  subtitle={dest.district?.name}
                  image={mediaImage(dest.thumbnail ?? dest.cover_image, dest.slug, 600, 800)}
                  badge={dest.rating > 0 ? `★ ${dest.rating.toFixed(1)}` : undefined}
                  tall
                  priority={i < 4}
                />
              ))
            )}
          </div>
          {trending.length === 0 && <SetupNotice />}
        </section>
      </ScrollReveal>

      {/* Popular Categories */}
      {categories.length > 0 && (
        <ScrollReveal>
          <PopularCategories categories={categories} />
        </ScrollReveal>
      )}

      {/* District Highlights */}
      {districts.length > 0 && (
        <ScrollReveal>
          <DistrictHighlights districts={districts} />
        </ScrollReveal>
      )}

      {/* Seasonal Recommendations */}
      <ScrollReveal>
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-kerala-green via-violet to-coffee p-8 text-center">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Plan Your Perfect Trip
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-white/80">
              Kerala is beautiful year-round. Discover the best time to visit based on your interests.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="glass rounded-2xl p-4 transition-transform hover:-translate-y-1">
                <p className="text-lg font-bold text-white">Winter</p>
                <p className="mt-1 text-xs text-white/70">Oct - Feb</p>
                <p className="mt-2 text-xs text-white/60">Beaches & Backwaters</p>
              </div>
              <div className="glass rounded-2xl p-4 transition-transform hover:-translate-y-1">
                <p className="text-lg font-bold text-white">Summer</p>
                <p className="mt-1 text-xs text-white/70">Mar - May</p>
                <p className="mt-2 text-xs text-white/60">Hill Stations</p>
              </div>
              <div className="glass rounded-2xl p-4 transition-transform hover:-translate-y-1">
                <p className="text-lg font-bold text-white">Monsoon</p>
                <p className="mt-1 text-xs text-white/70">Jun - Sep</p>
                <p className="mt-2 text-xs text-white/60">Green Landscapes</p>
              </div>
              <div className="glass rounded-2xl p-4 transition-transform hover:-translate-y-1">
                <p className="text-lg font-bold text-white">Festivals</p>
                <p className="mt-1 text-xs text-white/70">Aug - Jan</p>
                <p className="mt-2 text-xs text-white/60">Cultural Events</p>
              </div>
            </div>
          </div>
        </section>
      </ScrollReveal>
    </>
  );
}
