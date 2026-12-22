import type { EventRow } from "../../types/entities.ts";
import { eventWindow, isShowable } from "../events.ts";
import calendar from "./committee-calendar.json" with { type: "json" };

// A dated, reviewed first snapshot of the public programme. Keep the site
// independent of external calls between release and the first successful sync.
// It is never written back to Firestore, even when a publisher is offline.
export async function withFirstProgramme(
  rows: EventRow[],
  districts: Map<string, { name: string }>,
  now: Date,
  pending: (source: string) => Promise<boolean>,
): Promise<EventRow[]> {
  const district = [...districts].find(([, d]) => d.name.trim().toLowerCase() === calendar.district.toLowerCase());
  if (
    !district ||
    now.getTime() < Date.parse(calendar.captured) ||
    now.getTime() > Date.parse(calendar.captured) + 72 * 3600000 ||
    rows.some((r) => r.external_url?.startsWith(calendar.source)) ||
    !(await pending(calendar.source))
  )
    return rows;
  const extra: EventRow[] = [];
  for (const item of calendar.events) {
    const row: EventRow = {
      ...item,
      id: "programme-" + item.source_event_id,
      slug: item.source_event_id,
      district_id: district[0],
      end_time: null,
      featured: false,
      display_order: 0,
      status: "published",
      cover_image: null,
      created_at: calendar.captured,
      updated_at: null,
    };
    if (!isShowable(row, now) || !Number.isFinite(eventWindow(row).start.getTime())) continue;
    if (
      rows.some(
        (e) =>
          e.external_url === row.external_url ||
          (e.title.trim().toLowerCase() === row.title.trim().toLowerCase() && e.start_date === row.start_date),
      )
    )
      continue;
    extra.push(row);
  }
  return rows.concat(extra);
}
