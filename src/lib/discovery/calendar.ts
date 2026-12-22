import { Parser } from "htmlparser2";
import { eventWindow, validateEventDates } from "../events.ts";

export const tourism = "www.keralatourism.org";
export const carnivalSource = "https://cochincarnival.org/";
export const defaultSources = [
  carnivalSource,
  ...[
    "tourism-events",
    "traditional-festivals",
    "boat-races",
    "feasts",
    "patayani",
    "theyyam",
    "pooram",
    "music-festival",
  ].map((x) => "https://" + tourism + "/event/" + x + "/"),
];
export type District = { id: string; name: string };
export type Poster = { url: string; credit: string; license: string };
type Obj = Record<string, unknown>;
const object = (x: unknown): Obj => (x && typeof x === "object" && !Array.isArray(x) ? (x as Obj) : {});
const first = (x: unknown) => (Array.isArray(x) ? x[0] : x);
const clean = (x: unknown, max = 200) =>
  typeof x === "string"
    ? x
        .slice(0, 5000)
        .replace(/<[^<>]*>/g, " ")
        .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";
export const fold = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
export const dateIST = (ms: number) => new Date(ms + 19800000).toISOString().slice(0, 10);
export const dayMs = 86400000;
export function https(value: unknown, base?: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 685) return null;
  try {
    const url = new URL(value, base);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(url.hostname)
    )
      return null;
    url.hash = "";
    for (const k of [...url.searchParams.keys()]) if (/^utm_|^fbclid$/i.test(k)) url.searchParams.delete(k);
    return url.href.length <= 700 ? url.href : null;
  } catch {
    return null;
  }
}
export function trusted(url: string, allowed: Set<string>) {
  const value = https(url);
  if (!value) return false;
  const u = new URL(value);
  return allowed.has(u.hostname) && !/%(?:2f|5c|25|00)/i.test(u.pathname);
}
export function hosts(extra = "") {
  return new Set([
    tourism,
    new URL(carnivalSource).hostname,
    ...extra
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  ]);
}

function instant(raw: unknown) {
  if (typeof raw !== "string") return null;
  const m = /^(\d{4}-\d\d-\d\d)(?:[T ]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)(?:\.\d{1,6})?(Z|[+-]\d\d:?\d\d)?)?$/.exec(
    raw.trim(),
  );
  if (!m || validateEventDates({ start_date: m[1], start_time: null, end_date: null, end_time: null })) return null;
  if (!m[2]) return { date: m[1], time: null };
  const at = Date.parse(m[1] + "T" + m[2] + (m[3] ?? "+05:30"));
  return Number.isFinite(at) ? { date: dateIST(at), time: new Date(at + 19800000).toISOString().slice(11, 19) } : null;
}
const aliases: Record<string, string[]> = {
  thiruvananthapuram: ["trivandrum"],
  kollam: ["quilon"],
  alappuzha: ["alleppey"],
  ernakulam: ["kochi", "cochin"],
  thrissur: ["trichur"],
  palakkad: ["palghat"],
  kozhikode: ["calicut"],
  kannur: ["cannanore"],
  kasaragod: ["kasargod"],
};
function matchDistrict(place: string, districts: District[]) {
  const area = " " + fold(place) + " ";
  const matched = districts.filter((d) =>
    [fold(d.name), ...(aliases[fold(d.name)] ?? [])].some((k) => area.includes(" " + k + " ")),
  );
  return matched.length === 1 ? matched[0].id : null;
}
function category(s: string) {
  if (/\b(marathon|race run|half marathon)\b/i.test(s)) return "Sports";
  if (/\b(carnival|perunnal|feast|gajamela)\b/i.test(s)) return "Festival";
  if (/\b(food|culinary)\b/i.test(s)) return "Food festival";
  if (/\bconcert\b/i.test(s)) return "Concert";
  if (/\b(music|jazz)\b/i.test(s)) return "Music festival";
  if (/\b(temple|pooram)\b/i.test(s)) return "Temple festival";
  if (/\b(exhibition|expo)\b/i.test(s)) return "Exhibition";
  if (/\b(festival|fest)\b/i.test(s)) return "Festival";
  if (/\b(boat race|vallam kali)\b/i.test(s)) return "Tourism event";
  return "Public event";
}
export function licensedImage(x: unknown, source: string): Poster | null {
  for (const entry of (Array.isArray(x) ? x : [x]).slice(0, 6)) {
    const image = object(entry);
    const url = https(image.contentUrl ?? image.url, source);
    const license = https(image.license);
    const credit = clean(image.creditText ?? object(image.creator).name ?? image.copyrightNotice, 110);
    if (
      url &&
      license &&
      credit &&
      /^https:\/\/creativecommons\.org\/(?:publicdomain\/zero\/1\.0|licenses\/by\/4\.0)\/?$/.test(license)
    )
      return { url, credit, license };
  }
  return null;
}
export function normalize(o: Obj, source: string, districts: District[]) {
  const title = clean(o.name, 161),
    start = instant(o.startDate),
    end = instant(o.endDate);
  if (!title || title.length > 160 || !fold(title) || !start || (o.endDate && !end)) return null;
  const dates = {
    start_date: start.date,
    start_time: start.time,
    end_date: end?.date && end.date !== start.date ? end.date : null,
    end_time: end?.time ?? null,
  };
  if (validateEventDates(dates)) return null;
  const loc = object(first(o.location)),
    address = object(loc.address);
  const region = fold(clean(address.addressRegion));
  if (
    (region && region !== "kerala" && region !== "kl") ||
    (address.addressCountry &&
      !["india", "in"].includes(fold(clean(object(address.addressCountry).name ?? address.addressCountry))))
  )
    return null;
  const venue = clean(loc.name ?? first(o.location)),
    locality = clean(address.addressLocality ?? loc.address);
  const district_id = matchDistrict([venue, locality, clean(address.streetAddress), clean(o.district)].join(" "), districts);
  const location = [...new Set([venue, locality].filter(Boolean))].join(", ").slice(0, 200);
  const canonical = https(o.url ?? o["@id"], source) ?? source;
  const sameOrigin = new URL(canonical).origin === new URL(source).origin;
  const official = sameOrigin ? canonical : source;
  const status = clean(o.eventStatus).split("/").pop() || "EventScheduled";
  const cancelled = status === "EventCancelled" || status === "EventPostponed";
  const verified = !!(
    district_id &&
    venue &&
    sameOrigin &&
    !o.review &&
    ["EventScheduled", "EventRescheduled"].includes(status)
  );
  const ticket = https(object(first(o.offers)).url, source);
  const window = eventWindow(dates);
  // A feed URL is not an event identifier. Distinct occurrences on one feed must stay distinct.
  const rawId = clean(o.identifier ?? o["@id"], 400);
  const source_event_id =
    (new URL(official).hostname === tourism && /\/event\/.+\/\d+\/$/.test(new URL(official).pathname) ? official : rawId) ||
    (canonical !== source || new URL(source).pathname.match(/\/\d+\/?$/)
      ? official
      : fold(title) + "|" + (district_id ?? "") + "|" + start.date);
  return {
    ...dates,
    title,
    category: category(title + " " + clean(o["@type"])),
    description: clean(o.description, 1000) || null,
    district_id,
    location: location || null,
    starts_at: window.start.toISOString(),
    ends_at: window.end.toISOString(),
    canonical_url: official,
    source_event_id,
    source_url: source,
    external_url: official,
    ticket_url: ticket,
    source_status: status,
    poster: licensedImage(o.image, source) ?? licensedImage(object(first(o.organizer)).image, source),
    cancelled,
    verified,
  };
}
export type Candidate = NonNullable<ReturnType<typeof normalize>>;

// For Kerala Tourism, a category page embeds public cards in JSON string literals.
// Read just the typed data and follow only dated, internal /event/.../number/ links.
// Never evaluate page script or use the site's internal image server addresses.
function tourismCards(data: string) {
  const cards: Obj[] = [];
  if (!data.startsWith("self.__next_f.push(") || !data.includes("fromDate")) return cards;
  const tuple = JSON.parse(data.slice(data.indexOf("(") + 1, data.lastIndexOf(")")));
  if (typeof tuple[1] !== "string") return cards;
  for (const line of tuple[1].split("\n")) {
    if (!line.includes('"fromDate"')) continue;
    const body = line.slice(line.indexOf(":") + 1);
    if (!body.startsWith("[") && !body.startsWith("{")) continue;
    let root: unknown;
    try {
      root = JSON.parse(body);
    } catch {
      continue;
    }
    const stack = [root];
    while (stack.length && cards.length < 80) {
      const value = stack.pop();
      if (!value || typeof value !== "object") continue;
      const o = object(value),
        link = object(o.link);
      if (
        o.fromDate &&
        o.heading &&
        link.parent === "/event" &&
        typeof link.slug === "string" &&
        /^\/[a-z0-9-]+\/\d+\/$/i.test(link.slug)
      ) {
        cards.push({
          name: o.heading,
          startDate: o.fromDate,
          endDate: o.toDate || undefined,
          url: "https://" + tourism + "/event" + link.slug,
          review: true,
        });
      } else stack.push(...Object.values(value).slice(0, 500));
    }
  }
  return cards;
}
export function extract(body: string, source: string, districts: District[]) {
  const rows: Obj[] = [];
  function collect(value: unknown, depth = 0) {
    if (depth > 10 || rows.length >= 150) return;
    if (Array.isArray(value)) {
      for (const v of value.slice(0, 300)) collect(v, depth + 1);
      return;
    }
    const o = object(value),
      type = o["@type"];
    if ([type].flat().some((t) => typeof t === "string" && /(?:Event|Festival)$/.test(t))) rows.push(o);
    else
      for (const name of ["@graph", "itemListElement", "item", "mainEntity", "events"])
        if (o[name]) collect(o[name], depth + 1);
  }
  const official = new URL(source).hostname === tourism;
  if (/^\s*[\[{]/.test(body)) collect(JSON.parse(body));
  else {
    let kind = "",
      script = "",
      item: Record<string, string> | null = null,
      tag = "";
    const parser = new Parser(
      {
        onopentag(name, attrs) {
          if (name === "script") {
            kind = attrs.type === "application/ld+json" ? "ld" : official ? "calendar" : "";
            script = "";
          }
          if (name === "item") item = {};
          tag = name.split(":").pop() ?? "";
        },
        ontext(content) {
          if (kind) script += content;
          if (item && ["title", "link", "guid", "description", "startdate", "enddate", "location", "district"].includes(tag))
            item[tag] = (item[tag] ?? "") + content;
        },
        onclosetag(name) {
          if (name === "script" && kind) {
            try {
              if (kind === "ld") collect(JSON.parse(script));
              else rows.push(...tourismCards(script.trim()));
            } catch {
              /* Ignore malformed data blocks independently. */
            }
            kind = "";
          }
          if (name === "item" && item && rows.length < 150) {
            rows.push({
              name: item.title,
              identifier: item.guid,
              url: item.link?.trim(),
              description: item.description,
              startDate: item.startdate,
              endDate: item.enddate,
              location: item.location,
              district: item.district,
            });
            item = null;
          }
          tag = "";
        },
      },
      { recognizeCDATA: true },
    );
    parser.end(body);
  }
  return rows
    .slice(0, 150)
    .map((o) => normalize(o, source, districts))
    .filter((x) => x !== null);
}
