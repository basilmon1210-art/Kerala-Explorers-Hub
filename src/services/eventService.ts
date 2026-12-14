import { isFirebaseConfigured } from "@/lib/firebase/config";
import { publicDb } from "@/lib/firebase/firestore";
import { dateLabel, eventPhase, eventWindow, compareForDisplay, isShowable, timeLabel } from "@/lib/events";
import { taxonomyMaps } from "@/services/taxonomyService";
import type { EventCardData } from "@/components/common/EventsCarousel";
import type { EventRow } from "@/types/entities";

const FIELDS = [
  "title", "slug", "description", "category", "district_id", "location", "cover_image", "external_url", "start_date", "end_date",
  "start_time", "end_time", "featured", "display_order", "status",
];

/** Published, not-yet-finished events for the homepage, in display order. Never throws: the homepage must render without them. */
export async function fetchHomeEvents(limit = 8): Promise<EventCardData[]> {
  if (!isFirebaseConfigured) return [];
  try {
    const [rows, tax] = await Promise.all([
      publicDb.list<EventRow>("events", { where: [["status", "==", "published"]], select: FIELDS }),
      taxonomyMaps(),
    ]);
    const now = new Date();
    return rows
      .filter((e) => isShowable(e, now))
      .sort((a, b) => compareForDisplay(a, b, now))
      .slice(0, limit)
      .map((e) => {
        const w = eventWindow(e);
        return {
          id: e.id,
          title: e.title,
          category: e.category ?? null,
          district: e.district_id ? (tax.districts.get(e.district_id)?.name ?? null) : null,
          location: e.location ?? null,
          cover: e.cover_image ?? null,
          dateLabel: dateLabel(e),
          timeLabel: timeLabel(e),
          description: e.description ?? null,
          url: e.external_url ?? null,
          startsAt: w.start.toISOString(),
          endsAt: w.end.toISOString(),
          phase: eventPhase(e, now),
        };
      });
  } catch (err) {
    if ((err as { digest?: string })?.digest === "DYNAMIC_SERVER_USAGE") throw err; // let Next mark the route dynamic
    console.warn("fetchHomeEvents:", err instanceof Error ? err.message : err);
    return [];
  }
}
