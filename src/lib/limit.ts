// Bounded per-isolate burst guard. Never persist addresses, tokens or message contents.
const buckets = new Map<string, { end: number; count: number }>();
export function limited(key: string, max = 45) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.end <= now) {
    if (buckets.size >= 4096) buckets.delete(buckets.keys().next().value!);
    b = { end: now + 60000, count: 0 };
    buckets.set(key, b);
  }
  return ++b.count > max;
}
