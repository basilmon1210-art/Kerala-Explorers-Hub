import { carnivalSource, normalize, type Candidate, type District } from "./calendar.ts";

// The committee publishes its calendar in the public app bundle, not in the
// initial HTML. Follow only its same-origin versioned entry point. No eval.
export function calendarAsset(html: string) {
  const path = html.match(/<script\b[^>]*\bsrc=["'](\/assets\/index-[a-zA-Z0-9_-]{5,48}\.js)["']/i)?.[1];
  return path ? new URL(path, carnivalSource).href : null;
}
const months = "January February March April May June July August September October November December".split(" ");
function longDate(value: string) {
  const [d, m, y] = value.trim().split(/\s+/);
  const n = months.indexOf(m) + 1;
  return n ? [y, String(n).padStart(2, "0"), d.padStart(2, "0")].join("-") : "";
}
function wallTime(value: string) {
  const match = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(value);
  if (!match) return null;
  return String((Number(match[1]) % 12) + (match[3].toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0") + ":" + match[2];
}
type Programme = {
  id: string;
  name: string;
  dateISO: string;
  time: string;
  venue: string;
  category: string;
  endDateISO?: string;
  status?: string;
};
function programmes(source: string): Programme[] {
  // The first schedule is the full programme. A second list is registration
  // information and may list different dates for registration.
  const marker = "JSON.parse('";
  for (const part of source.split(marker, 50).slice(1)) {
    const end = part.indexOf("')");
    if (end < 0 || end > 250000) continue;
    const raw = part.slice(0, end);
    if (!raw.startsWith('[{"id":') || !raw.includes('"dateISO"')) continue;
    try {
      const list: unknown = JSON.parse(raw.replace(/\\'/g, "'"));
      if (!Array.isArray(list)) continue;
      return list
        .slice(0, 300)
        .filter(
          (p) =>
            p &&
            typeof p === "object" &&
            ["id", "name", "dateISO", "time", "category", "venue"].every((k) => typeof p[k] === "string") &&
            /^[a-z0-9-]{1,80}$/.test(p.id),
        );
    } catch {
      continue;
    }
  }
  return [];
}

// Select one public highlight per day so a large festival does not crowd
// out independent events elsewhere in Kerala. All links go to the organizer.
function priority(p: Programme) {
  if (/marathon/i.test(p.name)) return 10;
  if (/christmas|carol|rangoli|kolam|road decoration|switch-on|chavittu/i.test(p.name)) return 8;
  if (/parade ground/i.test(p.venue) && p.category === "Music") return 7;
  if (/live|concert|dance evening/i.test(p.name)) return 6;
  if (/music|dance|parade|ceremonies/i.test(p.category)) return 4;
  return 0;
}

export function readCarnival(source: string, districts: District[]): Candidate[] {
  const range = source.match(
    /["']opening-dates["'],children:["'](\d{1,2} [A-Za-z]+ \d{4})\s*[–—-]\s*(\d{1,2} [A-Za-z]+ \d{4})["']/,
  );
  if (!range) return [];
  const start = longDate(range[1]),
    end = longDate(range[2]);
  if (!start || !end || Date.parse(end) - Date.parse(start) > 45 * 86400000) return [];
  const year = start.slice(0, 4);
  const parent = normalize(
    {
      name: "Cochin Carnival",
      identifier: "carnival-" + year,
      location: "Fort Kochi",
      startDate: start,
      endDate: end,
      description:
        "Explore the carnival programme across Fort Kochi, from live music and local competitions to the New Year celebrations.",
    },
    carnivalSource,
    districts,
  );
  if (!parent?.verified) return [];
  const byDay = new Map<string, Programme>();
  const cancelled: Programme[] = [];
  for (const p of programmes(source)) {
    if (p.dateISO < start || p.dateISO > end || !p.venue.trim() || !wallTime(p.time) || !priority(p)) continue;
    if (/cancelled|postponed/i.test(p.status ?? "")) {
      cancelled.push(p);
      continue;
    }
    const current = byDay.get(p.dateISO);
    if (!current || priority(p) > priority(current)) byDay.set(p.dateISO, p);
  }
  if (!byDay.size && !cancelled.length) return [];
  const rows: Candidate[] = [{ ...parent, category: "Festival" }];
  for (const p of [...byDay.values(), ...cancelled]) {
    const race = /marathon/i.test(p.name);
    const concert = p.category === "Music";
    const venue = /\b(kochi|mattancherry|ernakulam)\b/i.test(p.venue) ? p.venue : p.venue + ", Fort Kochi";
    const c = normalize(
      {
        name: p.name,
        identifier: year + "-" + p.id,
        district: "Ernakulam",
        location: venue,
        url: carnivalSource + "programs?event=" + p.id,
        startDate: p.dateISO + "T" + wallTime(p.time),
        endDate: p.endDateISO,
        eventStatus: cancelled.includes(p) ? "EventCancelled" : "EventScheduled",
      },
      carnivalSource,
      districts,
    );
    if (!c) continue;
    rows.push({
      ...c,
      category: race ? "Sports" : concert ? "Concert" : "Cultural celebration",
      external_url: race && p.id === "marathon" ? "https://www.cochincarnivalmarathon.com/" : c.external_url,
    });
  }
  return rows;
}
