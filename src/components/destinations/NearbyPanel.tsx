"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDistance } from "@/lib/geo/nearby";
import type { Hotel, NearbyListing, Restaurant } from "@/types/entities";

type Kind = "hotels" | "restaurants";
type Listing = NearbyListing<Hotel> | NearbyListing<Restaurant>;

interface Page {
  status: "ok" | "no-coordinates";
  items: Listing[];
  total: number;
  page: number;
  hasMore: boolean;
}

const COPY = {
  hotels: {
    title: "Places to stay nearby",
    empty: "No verified hotels, resorts or homestays are listed within 5 km of this destination yet.",
    icon: "🏨",
  },
  restaurants: {
    title: "Places to eat nearby",
    empty: "No verified restaurants or cafés are listed within 5 km of this destination yet.",
    icon: "🍽",
  },
} as const;

/** Loads (lazily, on first open) and lists verified businesses within 5 km, nearest first. */
export default function NearbyPanel({
  kind,
  slug,
  hasCoordinates,
}: {
  kind: Kind;
  slug: string;
  hasCoordinates: boolean;
}) {
  const [items, setItems] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(hasCoordinates);
  const [failedPage, setFailedPage] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (next: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/nearby?destination=${encodeURIComponent(slug)}&type=${kind}&page=${next}`);
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Page;
        setItems((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return next === 1 ? data.items : [...prev, ...data.items.filter((i) => !seen.has(i.id))];
        });
        setTotal(data.total);
        setPage(data.page);
        setHasMore(data.hasMore);
      } catch {
        setFailedPage(next);
        setError("We couldn’t load nearby listings. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    [slug, kind],
  );

  useEffect(() => {
    if (hasCoordinates) void load(1);
  }, [hasCoordinates, load]);

  const copy = COPY[kind];
  const mapQuery = encodeURIComponent(`${kind} near ${slug.replaceAll("-", " ")}, Kerala, India`);

  if (!hasCoordinates) {
    return (
      <Notice icon="📍">
        Nearby {kind} can’t be calculated yet because this destination doesn’t have coordinates on record.
      </Notice>
    );
  }

  return (
    <section aria-label={copy.title} aria-busy={loading}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold text-kerala-green">{copy.title}</h2>
        {!loading && !error && total > 0 && (
          <p className="text-sm text-ink-soft">
            {total} within 5 km · nearest first
          </p>
        )}
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}{" "}
          <button type="button" onClick={() => load(failedPage)} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {loading && items.length === 0 && !error && (
        <ul className="mt-5 space-y-4" aria-hidden>
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-44 animate-pulse rounded-2xl bg-sand-light/50" />
          ))}
        </ul>
      )}

      {!loading && !error && items.length === 0 && <Notice icon={copy.icon}>{copy.empty}</Notice>}

      {!loading && items.length === 0 && (
        <div className="mt-4 text-center">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-kerala-green hover:underline"
          >
            Search Google Maps for nearby {kind} ↗
          </a>
        </div>
      )}

      {items.length > 0 && (
        <ul className="mt-5 space-y-4">
          {items.map((item) => (
            <li key={item.id}>{kind === "hotels" ? <HotelCard h={item as NearbyListing<Hotel>} /> : <RestaurantCard r={item as NearbyListing<Restaurant>} />}</li>
          ))}
        </ul>
      )}

      {hasMore && (
        <div className="mt-6 text-center">
          <button
            type="button"
            disabled={loading}
            onClick={() => load(page + 1)}
            className="rounded-full border border-kerala-green px-6 py-2.5 text-sm font-semibold text-kerala-green transition-colors hover:bg-kerala-green hover:text-white disabled:opacity-60"
          >
            {loading ? "Loading…" : "Show more"}
          </button>
        </div>
      )}
    </section>
  );
}

function Notice({ icon, children }: { icon: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 rounded-2xl bg-sand-light/50 px-6 py-10 text-center">
      <p aria-hidden className="text-3xl">{icon}</p>
      <p className="mx-auto mt-3 max-w-md text-sm text-ink-soft">{children}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cards — horizontal on desktop, stacked on mobile
// ---------------------------------------------------------------------------

function Photo({ src, alt, icon }: { src: string | null; alt: string; icon: string }) {
  return (
    <div className="relative h-48 w-full shrink-0 overflow-hidden bg-sand-light md:h-auto md:w-60 lg:w-72">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div aria-hidden className="flex h-full min-h-40 items-center justify-center text-4xl">{icon}</div>
      )}
    </div>
  );
}

function Rating({ rating, count }: { rating: number | null; count: number | null }) {
  if (!rating || rating <= 0) return null; // never show a fake / empty rating
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="rounded-lg bg-kerala-green px-2 py-1 text-xs font-bold text-white">{rating.toFixed(1)}</span>
      {count ? <span className="text-ink-soft">{count.toLocaleString("en-IN")} reviews</span> : null}
    </div>
  );
}

function Chips({ items, max = 5 }: { items: string[]; max?: number }) {
  if (!items?.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.slice(0, max).map((f) => (
        <li key={f} className="rounded-full bg-sand-light px-2.5 py-0.5 text-xs text-kerala-green">{f}</li>
      ))}
      {items.length > max && <li className="px-1 text-xs text-ink-soft">+{items.length - max} more</li>}
    </ul>
  );
}

function Contact({ phone, website }: { phone: string | null; website: string | null }) {
  if (!phone && !website) return null;
  return (
    <div className="flex flex-wrap gap-3 text-sm font-semibold">
      {website && (
        <a href={website} target="_blank" rel="noopener noreferrer nofollow" className="text-spice hover:text-spice-dark">
          Website →
        </a>
      )}
      {phone && (
        <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="text-kerala-green hover:underline">
          {phone}
        </a>
      )}
    </div>
  );
}

const shell = "flex flex-col overflow-hidden rounded-2xl border border-muted-border bg-white shadow-sm transition-shadow hover:shadow-md md:flex-row";

function HotelCard({ h }: { h: NearbyListing<Hotel> }) {
  return (
    <article className={shell}>
      <Photo src={h.image ?? h.images?.[0] ?? null} alt={h.name} icon="🏨" />
      <div className="flex flex-1 flex-col gap-3 p-5 md:flex-row md:justify-between">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-spice">{h.property_type}</p>
          <h3 className="font-display text-lg font-bold text-ink">
            {h.name} {h.verified && <span className="ml-1 align-middle text-xs font-medium text-kerala-green">✓ Verified</span>}
          </h3>
          <Rating rating={h.rating} count={h.review_count} />
          <p className="text-sm text-ink-soft">
            <span className="font-semibold text-kerala-green">📍 {formatDistance(h.distanceKm)} from here</span>
            {h.address ? ` · ${h.address}` : ""}
          </p>
          <Chips items={h.facilities} />
          <Contact phone={h.phone} website={h.website} />
        </div>
        {h.price_per_night != null && (
          <div className="shrink-0 border-t border-muted-border pt-3 md:border-l md:border-t-0 md:pl-5 md:pt-0 md:text-right">
            <p className="text-xs text-ink-soft">From</p>
            <p className="font-display text-2xl font-bold text-ink">₹{h.price_per_night.toLocaleString("en-IN")}</p>
            <p className="text-xs text-ink-soft">per night</p>
          </div>
        )}
      </div>
    </article>
  );
}

function RestaurantCard({ r }: { r: NearbyListing<Restaurant> }) {
  const kind = r.cuisines?.length ? r.cuisines.join(" · ") : r.restaurant_type;
  return (
    <article className={shell}>
      <Photo src={r.image ?? r.images?.[0] ?? null} alt={r.name} icon="🍽" />
      <div className="flex flex-1 flex-col gap-3 p-5 md:flex-row md:justify-between">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-spice">{kind}</p>
          <h3 className="font-display text-lg font-bold text-ink">
            {r.name} {r.verified && <span className="ml-1 align-middle text-xs font-medium text-kerala-green">✓ Verified</span>}
          </h3>
          <Rating rating={r.rating} count={r.review_count} />
          <p className="text-sm text-ink-soft">
            <span className="font-semibold text-kerala-green">📍 {formatDistance(r.distanceKm)} from here</span>
            {r.address ? ` · ${r.address}` : ""}
          </p>
          {r.opening_hours && <p className="text-sm text-ink-soft">🕒 {r.opening_hours}</p>}
          <Chips items={r.facilities} />
          <Contact phone={r.phone} website={r.website} />
        </div>
        {r.price_range && (
          <div className="shrink-0 border-t border-muted-border pt-3 md:border-l md:border-t-0 md:pl-5 md:pt-0 md:text-right">
            <p className="text-xs text-ink-soft">Price range</p>
            <p className="font-display text-lg font-bold text-ink">{r.price_range}</p>
          </div>
        )}
      </div>
    </article>
  );
}
