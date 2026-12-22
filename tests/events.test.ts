import test from "node:test";
import assert from "node:assert/strict";
import { canOptimizeImage, compareForDisplay, dateLabel, eventPlace, eventPhase, eventWindow, isShowable, timeLabel, validateEventDates } from "../src/lib/events.ts";
import type { EventRow } from "../src/types/entities.ts";

const ev = (o: Partial<EventRow>): EventRow => ({
  id: "e", title: "T", slug: "t", description: null, category: null, district_id: null, location: null, cover_image: null, external_url: null,
  start_date: "2027-01-14", end_date: null, start_time: null, end_time: null, featured: false, display_order: 0, status: "published", created_at: "", updated_at: null, ...o,
});
const at = (s: string) => new Date(s); // ISO with explicit offset

test("IST window: 18:30 IST is 13:00 UTC, whatever the server timezone", () => {
  const { start, end } = eventWindow(ev({ start_time: "18:30", end_time: "21:00" }));
  assert.equal(start.toISOString(), "2027-01-14T13:00:00.000Z");
  assert.equal(end.toISOString(), "2027-01-14T15:30:00.000Z");
});

test("phase uses the real IST window (boundaries)", () => {
  const e = ev({ start_time: "18:30", end_time: "21:00" });
  assert.equal(eventPhase(e, at("2027-01-14T18:29:59+05:30")), "upcoming");
  assert.equal(eventPhase(e, at("2027-01-14T18:30:00+05:30")), "happening_now");
  assert.equal(eventPhase(e, at("2027-01-14T21:00:00+05:30")), "happening_now");
  assert.equal(eventPhase(e, at("2027-01-14T21:00:01+05:30")), "completed");
});

test("all-day event: happening now all day in IST, completed the next IST day (not UTC)", () => {
  const e = ev({});
  assert.equal(eventPhase(e, at("2027-01-13T23:59:59+05:30")), "upcoming");
  assert.equal(eventPhase(e, at("2027-01-14T00:00:00+05:30")), "happening_now");
  assert.equal(eventPhase(e, at("2027-01-14T23:59:59+05:30")), "happening_now");
  assert.equal(eventPhase(e, at("2027-01-15T00:00:00+05:30")), "completed");
  // 2027-01-14 20:00 UTC is already 15 Jan 01:30 IST => completed, even though it is still the 14th in UTC
  assert.equal(eventPhase(e, at("2027-01-14T20:00:00Z")), "completed");
});

test("multi-day event stays 'happening now' until the end date", () => {
  const e = ev({ start_date: "2027-01-14", end_date: "2027-01-16" });
  assert.equal(eventPhase(e, at("2027-01-16T12:00:00+05:30")), "happening_now");
  assert.equal(eventPhase(e, at("2027-01-17T00:00:01+05:30")), "completed");
});

test("completed and unpublished events are never showable", () => {
  const now = at("2027-02-01T10:00:00+05:30");
  assert.equal(isShowable(ev({}), now), false);
  assert.equal(isShowable(ev({ start_date: "2027-03-01", status: "draft" }), now), false);
  assert.equal(isShowable(ev({ start_date: "2027-03-01", status: "archived" }), now), false);
  assert.equal(isShowable(ev({ start_date: "2027-03-01" }), now), true);
});

test("ordering: happening now first, then featured, then admin order, then soonest", () => {
  const now = at("2027-01-14T12:00:00+05:30");
  const list = [
    ev({ id: "late", start_date: "2027-03-01" }),
    ev({ id: "feat", start_date: "2027-05-01", featured: true }),
    ev({ id: "now", start_date: "2027-01-14" }),
    ev({ id: "ord", start_date: "2027-04-01", display_order: -1 }),
    ev({ id: "soon", start_date: "2027-02-01" }),
  ].sort((a, b) => compareForDisplay(a, b, now));
  assert.deepEqual(list.map((e) => e.id), ["now", "feat", "ord", "soon", "late"]);
});

test("labels", () => {
  assert.equal(dateLabel(ev({})), "14 Jan 2027");
  assert.equal(dateLabel(ev({ end_date: "2027-01-16" })), "14 – 16 Jan 2027");
  assert.equal(dateLabel(ev({ end_date: "2027-02-02" })), "14 Jan – 2 Feb 2027");
  assert.equal(timeLabel(ev({ start_time: "18:30:00", end_time: "21:00:00" })), "6:30 PM – 9:00 PM");
  assert.equal(timeLabel(ev({ start_time: "00:05" })), "12:05 AM");
  assert.equal(timeLabel(ev({})), "");
});

test("validation rejects bad dates/times and end-before-start", () => {
  const ok = { start_date: "2027-01-14", end_date: null, start_time: null, end_time: null };
  assert.equal(validateEventDates(ok), null);
  assert.match(validateEventDates({ ...ok, start_date: "2027-02-30" }) ?? "", /valid start date/);
  assert.match(validateEventDates({ ...ok, start_date: "" }) ?? "", /valid start date/);
  assert.match(validateEventDates({ ...ok, end_date: "2027-01-13" }) ?? "", /before it starts/);
  assert.match(validateEventDates({ ...ok, start_time: "25:00" }) ?? "", /Start time/);
  assert.match(validateEventDates({ ...ok, end_time: "10:00" }) ?? "", /start time before/);
  assert.match(validateEventDates({ ...ok, start_time: "10:00", end_time: "09:00" }) ?? "", /before it starts/);
});

test("only hosts that next.config allows go through next/image", () => {
  assert.equal(canOptimizeImage("https://abc.supabase.co/storage/v1/object/public/site-images/x.webp"), true);
  assert.equal(canOptimizeImage("https://abc.supabase.co/storage/v1/object/sign/chat-images/x.webp"), false);
  assert.equal(canOptimizeImage("https://evil.example/x.png"), false);
  assert.equal(canOptimizeImage("http://images.unsplash.com/x.png"), false);
  assert.equal(canOptimizeImage("not a url"), false);
});

test("venue labels include the district only once and preserve standalone district names", () => {
  assert.equal(eventPlace("Temple, Pathanamthitta", "Pathanamthitta"), "Temple, Pathanamthitta");
  assert.equal(eventPlace("Hall,  KOTTAYAM, ", "Kottayam"), "Hall,  KOTTAYAM");
  assert.equal(eventPlace("Kottayam Club", "Kottayam"), "Kottayam Club, Kottayam");
  assert.equal(eventPlace(null, "Alappuzha"), "Alappuzha");
  assert.equal(eventPlace("Hall", null), "Hall");
  assert.equal(eventPlace(null, null), "");
});
