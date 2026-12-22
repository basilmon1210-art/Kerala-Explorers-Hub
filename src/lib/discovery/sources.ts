import robotsParser from "robots-parser";
import { unstable_rethrow } from "next/navigation.js";
import { calendarAsset, readCarnival } from "./carnival.ts";
import { carnivalSource, extract, trusted, https, tourism, type Candidate, type District } from "./calendar.ts";

const bot = "KeralaExplorersHub";
const decoder = new TextDecoder();
export async function bounded(response: Response, limit: number) {
  if (!response.body || Number(response.headers.get("content-length")) > limit) throw Error("size");
  const reader = response.body.getReader(),
    chunks: Uint8Array[] = [];
  let n = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > limit) throw Error("size");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const bytes = new Uint8Array(n);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}
type Http = typeof fetch;
export function downloader(allowed: Set<string>, http: Http = fetch) {
  const policy = new Map<string, ReturnType<typeof robotsParser> | null>();
  const last = new Map<string, number>();
  let left = 16;
  const get = (url: string, headers: Record<string, string> = {}) => {
    if (left-- <= 0) throw Error("limit");
    return http(url, {
      headers: { "User-Agent": bot + "/1.0", ...headers },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(6500),
    });
  };
  return async (url: string, headers: Record<string, string> = {}) => {
    if (!trusted(url, allowed)) throw Error("host");
    const origin = new URL(url).origin,
      robots = origin + "/robots.txt";
    if (!policy.has(origin)) {
      policy.set(origin, null);
      const res = await get(robots);
      if (![404, 410, 204].includes(res.status) && !res.ok) throw Error("robots");
      const rules = res.status === 200 ? decoder.decode(await bounded(res, 256000)) : "";
      policy.set(origin, robotsParser(robots, rules));
    }
    const rules = policy.get(origin);
    if (!rules || rules.isAllowed(url, bot) !== true) throw Error("robots");
    const delay = rules.getCrawlDelay(bot) ?? 0.3;
    if (delay > 5) throw Error("delay");
    const wait = (last.get(origin) ?? 0) + Math.max(300, delay * 1000) - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    last.set(origin, Date.now());
    const response = await get(url, headers);
    if (response.status === 429 || response.status === 503) policy.set(origin, null);
    if (!response.ok && response.status !== 304) {
      await response.body?.cancel();
      throw Error("http");
    }
    return response;
  };
}
export type Download = ReturnType<typeof downloader>;
export type PageCache = { url: string; etag: string; modified: string; rows: Candidate[]; failures: number; retry: number };
export type SourceBatch = { rows: Candidate[]; cache: PageCache[]; failed: string[]; success: number; cursor: number };
export async function searchLinks(key: string, allowed: Set<string>, http: Http = fetch) {
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.searchParams.set(
    "q",
    "Kerala upcoming festival events " +
      [...allowed]
        .slice(0, 4)
        .map((host) => "site:" + host)
        .join(" OR "),
  );
  url.searchParams.set("count", "6");
  const res = await http(url, {
    redirect: "error",
    headers: { "X-Subscription-Token": key, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw Error("search");
  const result = JSON.parse(decoder.decode(await bounded(res, 200000)));
  return (result.web?.results ?? [])
    .map((x: { url: string }) => https(x.url))
    .filter((x: string | null) => x && trusted(x, allowed))
    .slice(0, 2) as string[];
}
export async function discover(
  sources: string[],
  districts: District[],
  previous: PageCache[],
  download: Download,
  now: number,
  until: string,
  cursor: number,
): Promise<SourceBatch> {
  const result: SourceBatch = { rows: [], cache: [], failed: [], success: 0, cursor };
  const cards = new Map<string, Candidate>();
  let remaining = 155000;
  async function page(url: string) {
    const old = previous.find((x) => x.url === url);
    const headers: Record<string, string> = {};
    if (old?.etag) headers["If-None-Match"] = old.etag;
    if (old?.modified) headers["If-Modified-Since"] = old.modified;
    try {
      if (old && old.retry > now) throw Error("backoff");
      const res = await download(url, headers);
      let rows: Candidate[];
      if (res.status === 304 && old) rows = old.rows;
      else {
        const body = decoder.decode(await bounded(res, 1400000));
        if (url === carnivalSource) {
          const asset = calendarAsset(body);
          if (!asset) throw Error("missing programme");
          rows = readCarnival(decoder.decode(await bounded(await download(asset), 1800000)), districts);
        } else rows = extract(body, url, districts);
      }
      if (!rows.length) throw Error("no dated records");
      const size = JSON.stringify(rows).length;
      if (size < remaining) {
        remaining -= size;
        result.cache.push({
          url,
          etag: (res.headers.get("etag") ?? old?.etag ?? "").slice(0, 250),
          modified: (res.headers.get("last-modified") ?? old?.modified ?? "").slice(0, 100),
          rows,
          failures: 0,
          retry: 0,
        });
      }
      result.success++;
      return rows;
    } catch (e) {
      unstable_rethrow(e);
      result.failed.push(url);
      const failures = Math.min((old?.failures ?? 0) + 1, 5);
      result.cache.push(
        old && old.retry > now
          ? old
          : { url, rows: [], etag: "", modified: "", failures, retry: now + Math.min(6 * 3600000, 300000 * 2 ** failures) },
      );
      return [];
    }
  }
  for (const url of new Set(sources.slice(0, 12))) {
    const rows = await page(url);
    for (const c of rows) {
      if (!c.cancelled && (c.start_date > until || Date.parse(c.ends_at) < now)) continue;
      if (
        new URL(url).hostname === tourism &&
        !c.verified &&
        !c.cancelled &&
        c.canonical_url !== url &&
        /^\/event\/[a-z0-9-]+\/\d+\/$/i.test(new URL(c.canonical_url).pathname)
      )
        cards.set(c.canonical_url, c);
      else result.rows.push(c);
    }
  }
  const queue = [...cards.values()].sort((a, b) => a.start_date.localeCompare(b.start_date));
  // Keep the soonest dates in the daily checks, rotating remaining detail slots.
  const count = Math.min(queue.length, sources.includes(carnivalSource) ? 4 : 5);
  const pinned = Math.min(2, count);
  const rotation = queue.length - pinned;
  for (let i = 0; i < count; i++) {
    const card = queue[i < pinned ? i : pinned + ((cursor + i - pinned) % rotation)];
    const details = await page(card.canonical_url);
    const match = details.find((c) => c.canonical_url === card.canonical_url);
    if (!match) {
      result.rows.push(card);
      continue;
    }
    if (
      match.source_status !== "EventRescheduled" &&
      (match.start_date !== card.start_date || (match.end_date ?? match.start_date) !== (card.end_date ?? card.start_date))
    )
      match.verified = false;
    result.rows.push(match);
  }
  if (result.rows.length > 150) {
    // Prioritize cancellations and near-term dates for unusually large calendars.
    result.rows.sort((a, b) => Number(b.cancelled) - Number(a.cancelled) || a.starts_at.localeCompare(b.starts_at));
    result.rows.length = 150;
    result.failed.push("Source limit reached. Narrow the discovery window.");
  }
  result.cursor = rotation ? (cursor + count - pinned) % rotation : 0;
  return result;
}
