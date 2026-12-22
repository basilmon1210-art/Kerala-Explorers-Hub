import { unstable_rethrow } from "next/navigation.js";
import { adminDb, type BatchOp } from "../firebase/firestore.ts";
import { carnivalSource, dateIST, dayMs, hosts, licensedImage, trusted, type District } from "./calendar.ts";
import { acquire, bindings, imagePath, mediaRoot, validKey, type Bindings, type MediaRecord } from "./media.ts";
import { counts, plan, settings, type Block, type Counts, type Managed, type Settings } from "./plan.ts";
import { discover, downloader, searchLinks, type PageCache } from "./sources.ts";

type Report = {
  day: string;
  stats: Counts;
  failed: string[];
  lastSuccess?: string;
  finished?: string;
  created: number;
  attempts: number;
  searches: number;
  cursor: number;
  scheduled?: string;
  owner?: string;
  lease?: number;
};
export const collection = "eventAutomation";
export async function overview(env: Bindings = bindings()) {
  const [config, report] = await Promise.all([
    adminDb.get<Settings>(collection, "settings"),
    adminDb.get<Report>(collection, "run"),
  ]);
  return {
    config: settings(config, hosts(env.EVENT_SOURCE_HOSTS)),
    report,
    storage: !!(env.EVENT_IMAGES && env.IMAGES),
    search: !!env.BRAVE_SEARCH_KEY,
  };
}

type Options = { now?: number; env?: Bindings; http?: typeof fetch; dry?: boolean; scheduled?: boolean };
export async function runDiscovery(options: Options = {}) {
  const now = options.now ?? Date.now(),
    day = dateIST(now),
    env = options.env ?? bindings(),
    dry = !!options.dry;
  const allowed = hosts(env.EVENT_SOURCE_HOSTS);
  const [raw, before] = await Promise.all([
    adminDb.get<Settings>(collection, "settings"),
    adminDb.versioned(collection, "run"),
  ]);
  const config = settings(raw, allowed);
  const previous = before?.row as Report | undefined;
  if (!dry && ((previous?.lease ?? 0) > now || (options.scheduled && previous?.scheduled === day)))
    return { state: "skipped", stats: counts(), failed: [] };
  const owner = crypto.randomUUID();
  const budget = previous?.day === day ? previous : undefined;
  const search = !!(config.enabled && env.BRAVE_SEARCH_KEY && (budget?.searches ?? 0) < config.searches && !dry);
  const images = !!(env.IMAGES && env.EVENT_IMAGES && config.images);
  const remaining = Math.max(0, config.images - (budget?.attempts ?? 0));
  const lock = {
    owner,
    lease: now + 10 * 60000,
    day,
    created: budget?.created ?? 0,
    attempts: budget?.attempts ?? 0,
    searches: (budget?.searches ?? 0) + Number(search),
  };
  const save = (version: string | undefined, data: object): BatchOp => ({
    op: version ? "update" : "create",
    col: collection,
    id: "run",
    data,
    version,
  });
  if (!dry) await adminDb.batch([save(before?.version, lock)]);
  async function checkpoint(data: object, ops: BatchOp[] = []) {
    const run = await adminDb.versioned(collection, "run");
    if (!run || run.row.owner !== owner) throw Error("Lease lost");
    await adminDb.batch([save(run.version, data), ...ops]);
  }
  try {
    const [records, districts, blocks, inventory, cached] = await Promise.all([
      adminDb.listVersioned<Managed>("events", { limit: 301 }),
      adminDb.list<District>("districts", { select: ["name"], limit: 30 }),
      adminDb.list<Block>("eventBlocks", { limit: 501 }),
      adminDb.list<MediaRecord>("eventMedia", { limit: 301 }),
      adminDb.get<{ pages: PageCache[] }>(collection, "sources"),
    ]);
    // Never infer ownership or absence from a truncated inventory.
    if (records.length > 300 || blocks.length > 500 || inventory.length > 300) throw Error("Review automation limits");
    const failed: string[] = [],
      sources = [...config.sources];
    if (search) {
      try {
        sources.push(...(await searchLinks(env.BRAVE_SEARCH_KEY!, allowed, options.http)));
      } catch (e) {
        unstable_rethrow(e);
        failed.push("Search provider");
      }
    }
    const until = dateIST(now + config.days * dayMs);
    const batch = await discover(
      config.enabled ? sources : [],
      districts,
      cached?.pages ?? [],
      downloader(allowed, options.http),
      now,
      until,
      previous?.cursor ?? 0,
    );
    failed.push(...batch.failed);
    const imageHosts = new Set([...allowed, ...hosts(env.EVENT_IMAGE_HOSTS)]);
    if (images) {
      let fallback: Record<string, unknown> = {};
      try {
        fallback = JSON.parse(env.EVENT_CATEGORY_IMAGES ?? "{}") ?? {};
      } catch {
        failed.push("Invalid category image configuration");
      }
      for (const candidate of batch.rows) {
        if (candidate.poster && !trusted(candidate.poster.url, imageHosts)) candidate.poster = null;
        const alternate = licensedImage(fallback[candidate.category], candidate.source_url);
        if (!candidate.poster && alternate && trusted(alternate.url, imageHosts)) candidate.poster = alternate;
      }
    }
    const registry = new Map(inventory.map((item) => [item.id, item]));
    const work = plan(records, batch.rows, blocks, now, until, lock.created, images, registry);
    const { stats, pending, ops, rows } = work;
    if (dry) return { state: "preview", stats, failed };
    for (const [id, item] of work.media) registry.set(id, { ...item, id });
    const waiting = rows.filter(
      (r) => r.pending_key && r.management === "auto" && r.status === "published" && !pending.has(r.id),
    );
    const queue = images && config.enabled ? waiting.sort((a, b) => a.id.localeCompare(b.id)) : [];
    const start = queue.length ? Math.floor(now / dayMs) % queue.length : 0;
    const uploads = queue.slice(start).concat(queue.slice(0, start)).slice(0, remaining);
    if (config.enabled) ops.push({ op: "set", col: collection, id: "sources", data: { pages: batch.cache } });
    const progress = {
      created: lock.created + work.created,
      attempts: lock.attempts + uploads.length,
      cursor: batch.cursor,
      ...(batch.rows.some((e) => e.source_url === carnivalSource && e.verified)
        ? { committeeSyncedAt: new Date(now).toISOString() }
        : {}),
    };
    // Reserve file names and daily quota, and hide expired cards BEFORE touching storage.
    await checkpoint(progress, ops);
    const finish: BatchOp[] = [];
    const download = downloader(imageHosts, options.http);
    for (const row of uploads) {
      const key = row.pending_key!,
        entry = registry.get(key);
      if (!entry || entry.owner !== row.id || !key.startsWith(row.id + "-")) continue;
      try {
        await acquire(key, entry.poster, env, download);
        const live = await adminDb.versioned("events", row.id);
        if (live?.row.management !== "auto" || live.row.pending_key !== key || live.row.status !== "published") continue;
        const { url, credit, license } = entry.poster;
        finish.push({
          op: "update",
          col: "events",
          id: row.id,
          version: live.version,
          data: {
            pending_key: null,
            cover_image: imagePath + key,
            image_key: key,
            image_source: url,
            image_attribution: credit,
            image_license: license,
          },
        });
        stats.images++;
      } catch (e) {
        unstable_rethrow(e);
        failed.push("Image for " + row.id);
      }
    }
    const held = new Set<string>();
    const removed = new Set<string>();
    let removals = 0;
    for (const [key, item] of registry) {
      const event = rows.find((r) => r.id === item.owner);
      if (event && !pending.has(event.id) && (event.image_key === key || event.pending_key === key)) continue;
      const shared = rows.some(
        (r) =>
          r.id !== item.owner && (r.image_key === key || r.pending_key === key || r.cover_image?.includes(imagePath + key)),
      );
      if (shared || !validKey(key) || key.slice(0, 37) !== item.owner || !env.EVENT_IMAGES || removals >= 3) {
        held.add(item.owner);
        continue;
      }
      try {
        removals++;
        await env.EVENT_IMAGES.delete(mediaRoot + key);
        removed.add(key);
        stats.released++;
      } catch (e) {
        unstable_rethrow(e);
        held.add(item.owner);
        failed.push("Cleanup for " + item.owner);
      }
    }
    // Keep the full journal while any file belonging to a pending event needs another attempt.
    for (const key of removed) {
      const owner = registry.get(key)!.owner;
      if (!held.has(owner) || !pending.has(owner)) finish.push({ op: "delete", col: "eventMedia", id: key });
    }
    const frozen = pending.size
      ? await adminDb.listVersioned<Managed>("events", { where: [["cleanup", "==", "pending"]], limit: 300 })
      : [];
    // A pending item is frozen against edits. Failed or shared object removals retain their journal.
    for (const id of pending) {
      if (held.has(id)) continue;
      const row = rows.find((r) => r.id === id)!;
      if (row.image_key && !registry.has(row.image_key)) {
        failed.push("Missing ownership record for " + id);
        continue;
      }
      const frozenEvent = frozen.find((entry) => entry.row.id === id && entry.row.management === "auto");
      if (!frozenEvent) continue;
      finish.push({ op: "delete", col: "events", id, version: frozenEvent.version });
      stats.deleted++;
    }
    const finished = new Date(now).toISOString();
    const report = {
      ...progress,
      lease: 0,
      owner: "",
      stats,
      failed,
      finished,
      ...(options.scheduled ? { scheduled: day } : {}),
      ...(batch.success ? { lastSuccess: finished } : {}),
    };
    await checkpoint(report, finish);
    return { state: config.enabled ? "complete" : "cleanup", stats, failed };
  } catch (error) {
    unstable_rethrow(error);
    if (!dry) {
      try {
        await checkpoint({
          owner: "",
          lease: 0,
          failed: ["Run interrupted. Retry after checking permissions and source limits."],
        });
      } catch (release) {
        unstable_rethrow(release);
      } // the lease also expires automatically
    }
    throw error;
  }
}
