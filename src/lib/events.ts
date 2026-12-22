import type { EventPhase, EventRow } from "../types/entities.ts";

/**
 * "What's New in Kerala" rules, pure and unit-tested. Every date/time an administrator types is wall-clock time in
 * Asia/Kolkata (IST, UTC+05:30, no daylight saving), so the window is built with an explicit +05:30 offset and never
 * depends on the server's or the visitor's timezone.
 */
export const IST = "+05:30";
export const EVENT_CATEGORIES = [
  "Festival", "Temple festival", "Cultural celebration", "Music festival", "Concert", "Party", "Public event",
  "Food festival", "Exhibition", "Sports", "Tourism event", "Local celebration", "Other",
] as const;

type Window = Pick<EventRow, "start_date" | "end_date" | "start_time" | "end_time">;
const hms = (t: string | null | undefined, fallback: string) => (t ? (t.length === 5 ? `${t}:00` : t.slice(0, 8)) : fallback);

/** Start/end instants. No start time = from 00:00; no end time = until 23:59:59 of the end date (end date defaults to the start date). */
export function eventWindow(e: Window): { start: Date; end: Date } {
  const start = new Date(`${e.start_date}T${hms(e.start_time, "00:00:00")}${IST}`);
  const end = new Date(`${e.end_date || e.start_date}T${hms(e.end_time, "23:59:59.999")}${IST}`);
  return { start, end };
}

export function eventPhase(e: Window, now: Date = new Date()): EventPhase {
  const { start, end } = eventWindow(e);
  if (now < start) return "upcoming";
  if (now <= end) return "happening_now";
  return "completed";
}

export const PHASE_LABEL: Record<EventPhase, string> = { upcoming: "Upcoming", happening_now: "Happening now", completed: "Completed" };

const fmt = (d: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...opts }).format(new Date(`${d}T12:00:00${IST}`));

/** Some approved sources already include the district in the venue address. */
export function eventPlace(location: string | null, district: string | null): string {
  const venue = location?.trim().replace(/[,\s]+$/, "") ?? "";
  const name = district?.trim() ?? "";
  const included = venue.split(",").some(part => part.trim().toLowerCase() === name.toLowerCase());
  return !name || included ? venue : [venue, name].filter(Boolean).join(", ");
}

/** "14 Jan 2027", "14 – 16 Jan 2027" or "30 Jan – 2 Feb 2027". */
export function dateLabel(e: Pick<EventRow, "start_date" | "end_date">): string {
  const { start_date: a, end_date: b } = e;
  if (!b || b === a) return fmt(a, { day: "numeric", month: "short", year: "numeric" });
  const left = a.slice(0, 7) === b.slice(0, 7) ? fmt(a, { day: "numeric" }) : fmt(a, a.slice(0, 4) === b.slice(0, 4) ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  return `${left} – ${fmt(b, { day: "numeric", month: "short", year: "numeric" })}`;
}

/** "6:30 PM" or "6:30 PM – 9:00 PM"; empty when no time was set. */
export function timeLabel(e: Pick<EventRow, "start_time" | "end_time">): string {
  const one = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  };
  if (!e.start_time) return "";
  return e.end_time ? `${one(e.start_time)} – ${one(e.end_time)}` : one(e.start_time);
}

/** Administrator ordering: happening now, then upcoming; inside each: featured, admin display order, soonest. */
export function compareForDisplay(a: EventRow, b: EventRow, now: Date = new Date()): number {
  const rank = (e: EventRow) => (eventPhase(e, now) === "happening_now" ? 0 : 1);
  return (
    rank(a) - rank(b) ||
    Number(b.featured) - Number(a.featured) ||
    a.display_order - b.display_order ||
    eventWindow(a).start.getTime() - eventWindow(b).start.getTime()
  );
}

/** Give nearer days precedence before applying the administrator's daily priorities. */
export function compareHomeEvents(a: EventRow, b: EventRow, now: Date): number {
  const rank = (e: EventRow) => eventPhase(e, now) === "happening_now" ? 0 : 1;
  return rank(a) - rank(b) || a.start_date.localeCompare(b.start_date) || compareForDisplay(a, b, now);
}

/** Events the homepage may show: published, and not yet completed. */
export const isShowable = (e: EventRow, now: Date = new Date()) => e.status === "published" && eventPhase(e, now) !== "completed";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const validDate = (s: string) => DATE_RE.test(s) && !Number.isNaN(new Date(`${s}T00:00:00${IST}`).getTime()) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/** Server-side validation of the admin form. Returns an error message, or null when valid. */
export function validateEventDates(f: { start_date: string; end_date: string | null; start_time: string | null; end_time: string | null }): string | null {
  if (!validDate(f.start_date)) return "Choose a valid start date";
  if (f.end_date && !validDate(f.end_date)) return "Choose a valid end date";
  if (f.start_time && !TIME_RE.test(f.start_time)) return "Start time must look like 18:30";
  if (f.end_time && !TIME_RE.test(f.end_time)) return "End time must look like 21:00";
  if (f.end_time && !f.start_time) return "Set a start time before an end time";
  const { start, end } = eventWindow({ start_date: f.start_date, end_date: f.end_date, start_time: f.start_time, end_time: f.end_time });
  if (end < start) return "The event cannot end before it starts";
  return null;
}

/** next/image only serves hosts listed in next.config.ts; anything else must use a plain <img> instead of crashing the page. */
export function canOptimizeImage(url: string): boolean {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    if (protocol !== "https:") return false;
    if (hostname.endsWith(".supabase.co")) return pathname.startsWith("/storage/v1/object/public/");
    return ["firebasestorage.googleapis.com", "storage.googleapis.com", "drive.google.com", "lh3.googleusercontent.com", "images.unsplash.com", "picsum.photos", "raw.githubusercontent.com"].includes(hostname);
  } catch {
    return false;
  }
}
