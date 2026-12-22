import photos from "./event-photos.json" with { type: "json" };

type PhotoKey = keyof typeof photos;
type Match = [RegExp, PhotoKey];

// Only reviewed photos qualify. Don't send event data to a third party while rendering.
// Keep named artists and specific festivals ahead of broader subjects and venues.
const specific: Match[] = [
  [/\bvedan\b/, "vedan"],
  [/\bsithara krishnakumar\b/, "sithara"],
  [/\bstephen devassy\b/, "stephen"],
  [/\bjob kurian\b/, "job"],
  [/\badoor\b.*\b(?:gajamela|parthasarathy)\b/, "adoor"],
  [/\barthunkal\b.*\b(?:perunnal|feast|basilica|church)\b/, "arthunkal"],
  [/\bathirampuzha\b.*\b(?:perunnal|feast|church)\b/, "athirampuzha"],
  [/\buthralikk?avu pooram\b/, "uthralikkavu"],
  [/\barattupuzha pooram\b/, "arattupuzha"],
  [/\bthrissur pooram\b/, "thrissur-pooram"],
  [/\b(?:marathon|half marathon|fun run|road race|10k run|5k run)\b/, "kochi-run"],
  [/\b(?:road decoration|christmas lights)\b/, "christmas-lights"],
  [/\b(?:christmas|carols?|xmas)\b/, "christmas-stars"],
  [/\brangoli\b/, "rangoli"],
  [/\bkolam\b/, "kolam"],
  [/\b(?:kochi|cochin) carnival\b/, "carnival"],
  [/\b(?:kochi|cochin) new year\b/, "kochi-lights"],
  [/\b(?:boat races?|vallam ?kali|chundan vallam)\b/, "boat-race"],
  [/\bkathakali\b/, "kathakali"],
  [/\btheyyam\b/, "theyyam"],
  [/\b(?:onam|pookk?alam|onaghosham)\b/, "onam"],
  [/\b(?:chenda|panchari melam|pandi melam)\b/, "chenda"],
  [/\b(?:houseboats?|backwaters?)\b/, "backwaters"],
];

const venues: Match[] = [
  [/\b(?:adoor.*parthasarathy|parthasarathy.*adoor)\b/, "adoor"],
  [/\barthunkal\b.*\b(?:basilica|church)\b|\b(?:basilica|church)\b.*\barthunkal\b/, "arthunkal"],
  [/\bathirampuzha\b.*\bchurch\b|\bchurch\b.*\bathirampuzha\b/, "athirampuzha"],
  [/\b(?:vasco da gama square|fort kochi beach|fort cochin beach)\b/, "fort-kochi"],
];

export function eventPhoto(title: string, category: string | null, location?: string | null) {
  const subject = title.toLowerCase();
  const place = location?.toLowerCase() ?? "";
  const key =
    specific.find(([pattern]) => pattern.test(subject))?.[1] ??
    venues.find(([pattern]) => pattern.test(place))?.[1] ??
    (/\b(?:concert|music festival|live band|gig|rap performance|dj)\b/i.test(subject + " " + (category ?? ""))
      ? "concert"
      : null) ??
    (/\b(?:fort kochi|fort cochin)\b/.test(place) ? "fort-kochi" : null);
  if (!key) return null;
  const entry = photos[key];
  return { ...entry, src: "/event-photos/" + key + ".jpg", publisher: "publisher" in entry ? entry.publisher : null };
}

export function googleImages(title: string, location?: string | null) {
  const query = [title, location, "Kerala"].filter(Boolean).join(" ");
  return "https://www.google.com/search?udm=2&q=" + encodeURIComponent(query);
}
