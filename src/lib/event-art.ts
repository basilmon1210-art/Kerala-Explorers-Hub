/** Shared original art lives with the site, outside managed photo cleanup. */
const illustrations: [RegExp, string][] = [
  [/marathon|running|\b\d+\s?k\b|fun run/, "run"],
  [/rangoli|kolam|pookalam/, "rangoli"],
  [/carol|choir/, "choir"],
  [/switch-on|road decoration|illumination/, "lights"],
  [/piano|devassy/, "piano"],
  [/fireworks|pappanji|midnight|new year/, "fireworks"],
  [/christmas|xmas/, "christmas"],
  [/athirampuzha|church/, "church"],
  [/perunnal|feast|basilica/, "feast"],
  [/arattupuzha|procession/, "shrine"],
  [/chenda|percussion|uthralikk?avu/, "chenda"],
  [/pooram|gajamela|elephant|temple/, "pooram"],
  [/live band|rock band/, "band"],
  [/sithara|vocal/, "vocals"],
  [/concert|music|rap performance|singer|dj\b|gig\b/, "concert"],
  [/dance|mohiniyattam/, "dance"],
  [/carnival|parade|arts|celebration|cultural/, "carnival"],
  [/boat|backwater|lake|tourism/, "backwaters"],
];

export function eventArtwork(title: string, category: string | null, venue?: string | null) {
  for (const text of [title, category, venue]) {
    if (!text) continue;
    const key = illustrations.find(([pattern]) => pattern.test(text.toLowerCase()))?.[1];
    if (key) return "/images/events/" + key + ".webp";
  }
  return "/images/events/backwaters.webp";
}
