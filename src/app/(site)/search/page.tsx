import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/components/common/PageHero";
import DestinationCard from "@/components/destinations/DestinationCard";
import EmptyState from "@/components/common/EmptyState";
import { tileImage } from "@/lib/images";
import { searchDestinations } from "@/services/destinationService";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search Destinations — Kerala Explorer Hub",
  description: "Search popular tourist destinations across Kerala by name, district, or category.",
};

const SEARCH_SUGGESTIONS = [
  "Munnar",
  "Houseboats",
  "Waterfalls",
  "Wayanad",
  "Kochi",
  "Beaches",
  "Bekal",
];

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function SearchPage({ searchParams }: PageProps) {
  const { q } = await searchParams;
  const term = q?.trim() ?? "";
  const results = term ? await searchDestinations(term) : [];

  return (
    <div>
      <PageHero
        crumb="Search"
        title="Search Kerala"
        subtitle="Discover places, art forms and recipes across Kerala"
        image={tileImage("kerala-search", 1600, 600)}
      />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-xl">
          <form
            action="/search"
            className="flex items-center gap-2 rounded-full bg-white p-1.5 shadow-md border border-sand-light focus-within:border-kerala-green"
          >
            <input
              type="search"
              name="q"
              defaultValue={term}
              placeholder="Search destinations (e.g. Munnar, Waterfalls, Alleppey)…"
              className="w-full bg-transparent px-4 py-2 text-sm outline-none placeholder:text-ink-soft/60"
            />
            <button
              type="submit"
              className="shrink-0 rounded-full bg-kerala-green px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kerala-green"
            >
              Search
            </button>
          </form>

          {/* Quick Suggestion Chips */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="text-ink-soft/80">Popular:</span>
            {SEARCH_SUGGESTIONS.map((suggestion) => (
              <Link
                key={suggestion}
                href={`/search?q=${encodeURIComponent(suggestion)}`}
                className="rounded-full bg-sand-light/70 px-3 py-1 font-medium text-kerala-green transition-colors hover:bg-sand-light"
              >
                {suggestion}
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-10">
          {term === "" ? (
            <p className="text-center text-sm text-ink-soft">
              Type a destination name or click a suggestion above to start searching.
            </p>
          ) : results.length === 0 ? (
            <EmptyState
              title={`No results for “${term}”`}
              message="Try a different spelling, a broader term, or explore our curated destination list."
              actionLabel="Browse All Destinations"
              actionHref="/destinations"
            />
          ) : (
            <div>
              <p className="mb-6 text-sm font-semibold text-ink-soft">
                Found <strong className="text-kerala-green">{results.length}</strong> {results.length === 1 ? "result" : "results"} matching “{term}”
              </p>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {results.map((dest) => (
                  <DestinationCard key={dest.id} destination={dest} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

