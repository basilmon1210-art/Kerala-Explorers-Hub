import { unstable_rethrow } from "next/navigation";
import { withFirstProgramme } from "@/lib/discovery/highlights";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { programmePending, publicDb } from "@/lib/firebase/firestore";
import { dateLabel, eventPhase, eventWindow, compareHomeEvents, isShowable, timeLabel } from "@/lib/events";
import { taxonomyMaps } from "@/services/taxonomyService";
import type { EventCardData } from "@/components/common/EventsCarousel";
import type { EventRow } from "@/types/entities";

const FIELDS = [
  "title", "slug", "description", "category", "district_id", "location", "cover_image", "image_attribution", "image_license", "image_source", "external_url", "start_date", "end_date",
  "start_time", "end_time", "featured", "display_order", "status",
];

/** Published, not-yet-finished events for the homepage, in display order. Ordinary failures leave the carousel empty. */
export async function fetchHomeEvents(limit = 8): Promise<EventCardData[]> {
  if (!isFirebaseConfigured) return [];
  try {
    const [rows, tax] = await Promise.all([
      publicDb.list<EventRow>("events", { where: [["status", "==", "published"]], select: FIELDS }),
      taxonomyMaps(),
    ]);
    const now = new Date();
    let events = rows;
    try {
      events = await withFirstProgramme(rows, tax.districts, now, programmePending);
    } catch (error) {
      unstable_rethrow(error);
      // A failed source-status check must not hide the published catalogue.
      console.warn("Unable to confirm programme sync status");
    }
    return events
      .filter((e) => isShowable(e, now))
      .sort((a, b) => compareHomeEvents(a, b, now))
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
          credit: e.image_attribution && e.image_license && e.image_source ? {name:e.image_attribution,license:e.image_license,source:e.image_source} : null,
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
    unstable_rethrow(err);
    console.warn("fetchHomeEvents:", err instanceof Error ? err.message : err);
    return [];
  }
}
