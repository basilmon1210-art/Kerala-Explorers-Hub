"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import dynamic from "next/dynamic";

// Panel code is downloaded only when a visitor first opens a tab that needs it.
const PhotosPanel = dynamic(() => import("@/components/destinations/PhotosPanel"), {
  loading: () => <div className="h-44 animate-pulse rounded-2xl bg-sand-light/50" aria-hidden />,
});
const NearbyPanel = dynamic(() => import("@/components/destinations/NearbyPanel"), {
  loading: () => <div className="h-44 animate-pulse rounded-2xl bg-sand-light/50" aria-hidden />,
});

type TabId = "overview" | "photos" | "restaurants" | "hotels";

// Exact order required: Overview, Photos, Restaurants, Hotels.
const TABS: Array<{ id: TabId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "photos", label: "Photos" },
  { id: "restaurants", label: "Restaurants" },
  { id: "hotels", label: "Hotels" },
];

/**
 * Overview / Hotels / Restaurants tabs for a tourist destination.
 * The Overview is server-rendered (passed in as children), so it is in the
 * initial HTML for fast loads and SEO. Hotels and Restaurants fetch their
 * nearby listings only the first time the visitor opens them.
 */
export default function DestinationTabs({
  slug,
  hasCoordinates,
  overview,
  overviewOnly,
}: {
  slug: string;
  hasCoordinates: boolean;
  overview: ReactNode;
  /** Rendered ONLY while the Overview tab is active (unmounted on every other tab) — the comment section. */
  overviewOnly?: ReactNode;
}) {
  const [active, setActive] = useState<TabId>("overview");
  // Panels mount on first visit and then stay mounted (keeps results + scroll state).
  const [visited, setVisited] = useState<Record<TabId, boolean>>({ overview: true, photos: false, restaurants: false, hotels: false });
  const refs = useRef<Record<TabId, HTMLButtonElement | null>>({ overview: null, photos: null, restaurants: null, hotels: null });

  const select = useCallback((id: TabId, updateHash = true) => {
    setActive(id);
    setVisited((v) => (v[id] ? v : { ...v, [id]: true }));
    if (updateHash) history.replaceState(null, "", id === "overview" ? location.pathname + location.search : `#${id}`);
  }, []);

  // Deep links: /destinations/munnar#hotels
  useEffect(() => {
    const fromHash = location.hash.replace("#", "") as TabId;
    if (fromHash === "photos" || fromHash === "hotels" || fromHash === "restaurants") select(fromHash, false);
  }, [select]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = TABS.findIndex((t) => t.id === active);
    let next = i;
    if (e.key === "ArrowRight") next = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    select(TABS[next].id);
    refs.current[TABS[next].id]?.focus();
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label="Destination sections"
        onKeyDown={onKeyDown}
        className="sticky top-16 z-30 -mx-4 grid grid-cols-2 gap-x-1 min-[420px]:grid-cols-[auto_auto_auto_auto] sm:flex border-b border-muted-border bg-coconut-white px-4 sm:mx-0 sm:px-0"
      >
        {TABS.map((t) => {
          const selected = active === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el;
              }}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(t.id)}
              className={`border-b-2 px-1 py-3 font-display text-sm sm:px-5 font-semibold transition-colors sm:text-base ${
                selected
                  ? "border-kerala-green text-kerala-green"
                  : "border-transparent text-text-muted hover:text-kerala-green"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id="panel-overview" aria-labelledby="tab-overview" hidden={active !== "overview"} className="pt-8">
        {overview}
        {active === "overview" && overviewOnly}
      </div>
      <div role="tabpanel" id="panel-photos" aria-labelledby="tab-photos" hidden={active !== "photos"} className="pt-8">
        {visited.photos && <PhotosPanel slug={slug} />}
      </div>
      {(["restaurants", "hotels"] as const).map((kind) => (
        <div
          key={kind}
          role="tabpanel"
          id={`panel-${kind}`}
          aria-labelledby={`tab-${kind}`}
          hidden={active !== kind}
          className="pt-8"
        >
          {visited[kind] && <NearbyPanel kind={kind} slug={slug} hasCoordinates={hasCoordinates} />}
        </div>
      ))}
    </div>
  );
}
