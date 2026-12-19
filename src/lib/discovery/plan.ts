import { createHash } from "node:crypto";
import { eventPhase } from "../events.ts";
import type { EventRow } from "../../types/entities.ts";
import { fold, dateIST, defaultSources, trusted, type Candidate } from "./calendar.ts";
import { newKey, type MediaRecord } from "./media.ts";
import type { BatchOp } from "../firebase/firestore.ts";

export type Settings = { enabled: boolean; sources: string[]; days: number; images: number; searches: number };
export function settings(raw: Partial<Settings> | null, allowed: Set<string>): Settings {
  const cap = (n: unknown, min: number, max: number, fallback: number) =>
    typeof n === "number" && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  return {
    enabled: raw?.enabled !== false,
    sources: [...new Set(raw?.sources ?? defaultSources)].filter((url) => trusted(url, allowed)).slice(0, 10),
    days: cap(raw?.days, 1, 90, 90),
    images: cap(raw?.images, 0, 2, 2),
    searches: cap(raw?.searches, 0, 1, 0),
  };
}
export type Managed = EventRow & {
  management?: "auto" | "manual";
  source_url?: string;
  canonical_url?: string;
  source_event_id?: string;
  origin_id?: string;
  fingerprint?: string;
  verification?: string;
  source_status?: string;
  pending_key?: string | null;
  image_key?: string | null;
  image_source?: string | null;
  cleanup?: string;
  last_verified_at?: string;
};
export type Versioned = { row: Managed; version: string };
export type Block = { origin_id: string; fingerprint: string };
export const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);
const basis = (s: string) =>
  fold(s)
    .replace(/\b20\d\d\b/g, "")
    .trim();
const district = (e: { district_id: string | null }) => e.district_id ?? "";
const fingerprint = (e: Pick<Candidate, "title" | "district_id" | "start_date">) =>
  hash([basis(e.title), district(e), e.start_date].join("|"));
const identity = (c: Candidate) => hash(new URL(c.source_url).hostname + "|" + c.source_event_id);
const auto = (e: Managed) => e.management === "auto" && /^auto-[a-f0-9]{32}$/.test(e.id);
export const counts = () => ({
  discovered: 0,
  published: 0,
  updated: 0,
  review: 0,
  skipped: 0,
  expired: 0,
  deleted: 0,
  images: 0,
  released: 0,
});
export type Counts = ReturnType<typeof counts>;

export function plan(
  existing: Versioned[],
  input: Candidate[],
  blocks: Block[],
  now: number,
  until: string,
  createdToday: number,
  images: boolean,
  existingMedia: Map<string, MediaRecord> = new Map(),
) {
  const ops: BatchOp[] = [],
    media = new Map<string, MediaRecord>(),
    stats = counts(),
    stamp = new Date(now).toISOString();
  const rows = existing.map((e) => ({ ...e.row })),
    versions = new Map(existing.map((e) => [e.row.id, e.version]));
  const changed = new Set<string>(),
    pending = new Set<string>();
  const blocked = new Set(blocks.flatMap((b) => [b.origin_id, b.fingerprint]));
  let active = 0,
    created = 0;
  function edit(row: Managed, data: Partial<Managed>) {
    ops.push({
      op: "update",
      col: "events",
      id: row.id,
      version: versions.get(row.id),
      data: { ...data, updated_at: stamp },
    });
    Object.assign(row, data);
    changed.add(row.id);
  }
  const live = new Set(
    input.filter((c) => c.verified && c.start_date <= until && Date.parse(c.ends_at) >= now).map(identity),
  );
  for (const row of rows) {
    const renewed = row.origin_id && live.has(row.origin_id);
    if (auto(row) && (row.cleanup === "pending" || (!renewed && eventPhase(row, new Date(now)) === "completed"))) {
      if (row.cleanup !== "pending") {
        edit(row, { cleanup: "pending", status: "archived", pending_key: null });
        stats.expired++;
      }
      pending.add(row.id);
    } else if (row.status !== "archived" && eventPhase(row, new Date(now)) !== "completed") active++;
  }
  const ordered = [...input].sort(
    (a, b) =>
      Number(b.cancelled) - Number(a.cancelled) ||
      Number(b.verified) - Number(a.verified) ||
      a.starts_at.localeCompare(b.starts_at),
  );
  stats.discovered = ordered.length;
  for (const c of ordered) {
    const origin_id = identity(c),
      fp = fingerprint(c);
    if (blocked.has(origin_id) || blocked.has(fp)) {
      stats.skipped++;
      continue;
    }
    const current = rows.find(
      (r) =>
        r.origin_id === origin_id ||
        (r.canonical_url === c.canonical_url && r.canonical_url !== r.source_url && c.canonical_url !== c.source_url),
    );
    const same = rows.find(
      (r) =>
        r.fingerprint === fp ||
        (basis(r.title) === basis(c.title) &&
          (!r.district_id || !c.district_id || r.district_id === c.district_id) &&
          (r.start_date === c.start_date ||
            (r.start_date.slice(0, 4) === c.start_date.slice(0, 4) &&
              r.location &&
              fold(r.location) === fold(c.location ?? "")))),
    );
    // A different publisher cannot cancel or change the primary record.
    if (!current && same) {
      stats.skipped++;
      continue;
    }
    if (current && (!auto(current) || changed.has(current.id) || pending.has(current.id))) {
      stats.skipped++;
      continue;
    }
    if (c.cancelled) {
      if (current && current.source_url === c.source_url && current.source_status !== c.source_status) {
        edit(current, {
          source_status: c.source_status,
          verification: "withdrawn",
          status: "archived",
          last_verified_at: stamp,
          pending_key: null,
        });
        stats.updated++;
      } else stats.skipped++;
      continue;
    }
    if (c.start_date > until || Date.parse(c.ends_at) < now) {
      stats.skipped++;
      continue;
    }
    if ((!current && created + createdToday >= 20) || ((!current || current.status === "archived") && active >= 100)) {
      stats.skipped++;
      continue;
    }
    if (current?.status === "published" && !c.verified) {
      if (current.verification !== "review") {
        edit(current, { verification: "review" });
        stats.review++;
      } else stats.skipped++;
      continue;
    }
    const id = current?.id ?? "auto-" + origin_id;
    const conflict = ordered.some(
      (d) =>
        d !== c &&
        !d.cancelled &&
        basis(c.title) === basis(d.title) &&
        c.district_id === d.district_id &&
        (identity(d) === origin_id ||
          c.start_date === d.start_date ||
          (!!d.location &&
            fold(d.location) === fold(c.location ?? "") &&
            d.start_date.slice(0, 4) === c.start_date.slice(0, 4))) &&
        (d.start_date !== c.start_date ||
          d.ends_at !== c.ends_at ||
          d.starts_at !== c.starts_at ||
          (d.verified && c.verified && d.location !== c.location)),
    );
    const { poster,cancelled,verified:eligible, ...fields } = c;
    const verified = eligible && !cancelled && !conflict;
    if (!verified && current?.verification === "withdrawn") {
      stats.skipped++;
      continue;
    }
    const data = {
      ...fields,
      management: "auto" as const,
      origin_id,
      fingerprint: fp,
      verification: verified ? "verified" : "review",
      status: verified ? ("published" as const) : ("draft" as const),
    };
    const patch: Partial<Managed> = { ...data };
    if (
      images &&
      verified &&
      poster &&
      (!current?.pending_key || existingMedia.get(current.pending_key)?.poster.url !== poster.url) &&
      (!current?.image_key || current.image_source !== poster.url)
    ) {
      const key = newKey(id);
      media.set(key, { owner: id, poster, created_at: stamp });
      patch.pending_key = key;
    }
    if (current?.image_key && poster && current.image_source === poster.url) {
      patch.image_attribution = poster.credit;
      patch.image_license = poster.license;
    }
    if (current?.pending_key && verified && !poster) patch.pending_key = null;
    if (current && Object.entries(patch).every(([k, v]) => current[k as keyof Managed] === v)) {
      stats.skipped++;
      continue;
    }
    if (verified) patch.last_verified_at = stamp;
    else stats.review++;
    if (verified && current?.status !== "published") stats.published++;
    if (current) {
      if (current.status === "archived") active++;
      edit(current, patch);
      stats.updated++;
    } else {
      const row = {
        ...data,
        ...patch,
        id,
        slug: "event-" + origin_id,
        cover_image: null,
        display_order: 0,
        featured: false,
        created_at: stamp,
        updated_at: stamp,
      };
      const { id: docId, ...values } = row;
      rows.push(row);
      changed.add(id);
      ops.push({ op: "create", col: "events", id: docId, data: values });
      created++;
      active++;
    }
  }
  for (const [id, data] of media) ops.push({ op: "create", col: "eventMedia", id, data });
  return { ops, rows, media, pending, stats, created, day: dateIST(now) };
}
