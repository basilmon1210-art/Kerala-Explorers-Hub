"use client";

import { useCallback, useEffect, useState } from "react";
import PhotoUploader from "@/components/destinations/PhotoUploader";
import UserBadges from "@/components/common/UserBadges";
import { driveThumbUrl } from "@/lib/drive/availability";
import type { PublicBadge } from "@/lib/badges/lookup";

interface Item {
  id: string;
  drive_file_id: string;
  caption: string | null;
  contributor: { id: string; name: string; badges: PublicBadge[] };
}

/** Approved community photos for a destination, served from the contributors' own Google Drive. */
export default function PhotosPanel({ slug }: { slug: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // A file deleted/trashed in Drive stops loading before our sync catches up: hide it right away.
  const [broken, setBroken] = useState<Set<string>>(new Set());

  const load = useCallback(async (next: number) => {
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(`/api/destination-photos?destination=${encodeURIComponent(slug)}&page=${next}`);
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { items: Item[]; hasMore: boolean };
      setItems((prev) => (next === 1 ? data.items : [...prev, ...data.items.filter((i) => !prev.some((p) => p.id === i.id))]));
      setHasMore(data.hasMore);
      setPage(next);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => { void load(1); }, [load]);

  const visible = items.filter((i) => !broken.has(i.id));

  return (
    <section aria-label="Community photos" className="space-y-6">
      <PhotoUploader slug={slug} />

      {error && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          We couldn’t load photos. <button type="button" className="font-semibold underline" onClick={() => load(1)}>Retry</button>
        </div>
      )}
      {loading && items.length === 0 && !error && (
        <div className="columns-2 gap-4 md:columns-3" aria-hidden>
          {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="mb-4 h-44 animate-pulse rounded-2xl bg-sand-light/50" />)}
        </div>
      )}
      {!loading && !error && visible.length === 0 && (
        <div className="rounded-2xl bg-sand-light/50 px-6 py-10 text-center">
          <p aria-hidden className="text-3xl">📷</p>
          <p className="mx-auto mt-3 max-w-md text-sm text-ink-soft">No community photos yet. Be the first to share one!</p>
        </div>
      )}

      {visible.length > 0 && (
        <ul className="columns-2 gap-4 md:columns-3">
          {visible.map((p) => (
            <li key={p.id} className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-muted-border bg-white shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={driveThumbUrl(p.drive_file_id, 800)}
                srcSet={`${driveThumbUrl(p.drive_file_id, 480)} 480w, ${driveThumbUrl(p.drive_file_id, 800)} 800w, ${driveThumbUrl(p.drive_file_id, 1200)} 1200w`}
                sizes="(min-width: 768px) 33vw, 50vw"
                alt={p.caption ?? `Photo shared by ${p.contributor.name}`}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                style={{aspectRatio:"auto 4 / 3"}} className="w-full bg-sand-light object-cover"
                onError={() => setBroken((b) => new Set(b).add(p.id))}
              />
              <div className="space-y-1 p-3">
                {p.caption && <p className="text-sm text-ink">{p.caption}</p>}
                <p className="text-xs text-ink-soft">
                  📷 <a href={`/profile/${p.contributor.id}`} className="hover:underline">{p.contributor.name}</a> <UserBadges badges={p.contributor.badges} max={2} />
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <div className="text-center">
          <button type="button" disabled={loading} onClick={() => load(page + 1)} className="rounded-full border border-kerala-green px-6 py-2.5 text-sm font-semibold text-kerala-green hover:bg-kerala-green hover:text-white disabled:opacity-60">
            {loading ? "Loading…" : "Show more photos"}
          </button>
        </div>
      )}
    </section>
  );
}
