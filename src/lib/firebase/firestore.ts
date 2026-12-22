import { unstable_rethrow } from "next/navigation.js";
import { firebaseEnv } from "./runtime.ts";
import {
  buildStructuredQuery,
  decodeDocument,
  encodeFields,
  updateMask,
  type Doc,
  type FsValue,
  type QueryOptions,
} from "./codec.ts";
import {fields,gates} from "./public-fields.ts";
import { getAccessToken, projectId } from "./token.ts";
import { FirestoreError } from "../db/errors.ts";
/**
 * Firestore over REST (firebase-admin/gRPC do not run on Cloudflare Workers).
 *
 *  - `publicDb`  : server-mediated, allowlisted, read-only, CACHED.
 *  - `adminDb`   : service-account access, read + write, NEVER cached.
 *
 * Caching (public reads only) — why not the Worker Cache API: it is a silent no-op on
 * `*.workers.dev`, and Next's data cache has no persistent backend in this OpenNext setup.
 * Layers, fastest first:
 *   1. per-isolate memory, TTL per collection, identical in-flight requests deduplicated;
 *   2. OPTIONAL Workers KV shared by all isolates — active only if a KV binding named
 *      `KEH_CACHE` exists (see docs/SECURITY.md); otherwise skipped.
 * Failed reads (incl. 429) are never cached and never retried. If Firestore fails, the last
 * good copy (≤ 24 h old) is served instead of an empty page, and public reads back off for
 * 60 s after a 429 so a quota outage does not trigger more traffic.
 */
export type { Doc, QueryOptions, Where } from "./codec.ts";

type Any = Record<string, any>;

export { FirestoreError };

/** Tag used by `revalidateTag` for a collection's cached reads. */
export const collectionTag = (col: string) => `fs:${col}`;

const baseUrl = () => {
  const emu = process.env.FIRESTORE_EMULATOR_HOST;
  const root = emu ? `http://${emu}` : "https://firestore.googleapis.com";
  return `${root}/v1/projects/${projectId()}/databases/(default)/documents`;
};
const docName = (col: string, id: string) => {
  if (!id || id.includes("/")) throw new FirestoreError(400, `Invalid document id: ${id}`);
  return `projects/${projectId()}/databases/(default)/documents/${col}/${id}`;
};

async function call(admin: boolean, method: "GET" | "POST", path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (admin) {
    headers.Authorization = `Bearer ${process.env.FIRESTORE_EMULATOR_HOST ? "owner" : await getAccessToken()}`;
  }
  return fetch(`${baseUrl()}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
}

async function ok(res: Response): Promise<Response> {
  if (res.ok) return res;
  let msg = res.statusText || `HTTP ${res.status}`;
  try {
    msg = ((await res.json()) as { error?: { message?: string } })?.error?.message ?? msg;
  } catch {
    /* non-JSON error body */
  }
  throw new FirestoreError(res.status, msg);
}

// ---------------------------------------------------------------------------
// Public read cache
// ---------------------------------------------------------------------------
const MIN = 60_000;
const TTL_MS: Record<string, number> = {
  districts: 120 * MIN,
  categories: 120 * MIN,
  subcategories: 120 * MIN,
  destinations: 30 * MIN,
};
const DEFAULT_TTL_MS = 10 * MIN;
const STALE_MAX_MS = 24 * 60 * MIN;
const BACKOFF_MS = 60_000;
const STAMP_REFRESH_MS = 60_000;
const MAX_ENTRIES = 300;

interface Entry {
  col: string;
  at: number;
  data: unknown;
}
interface KV {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>;
}

const mem = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const localStamp = new Map<string, number>(); // collection -> last invalidation (ms)
const kvStamp = new Map<string, { v: number; checked: number }>();
let blockedUntil = 0;

function kv(): KV | null {
  return (firebaseEnv().KEH_CACHE as KV | undefined) ?? null;
}

async function digest(input: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function stampFor(col: string, store: KV | null): Promise<number> {
  const local = localStamp.get(col) ?? 0;
  if (!store) return local;
  const known = kvStamp.get(col);
  if (known && Date.now() - known.checked < STAMP_REFRESH_MS) return Math.max(local, known.v);
  let v = known?.v ?? 0;
  try {
    v = Number(await store.get(`inv:${col}`, "json")) || 0;
  } catch (err) {
    unstable_rethrow(err);
    /* KV hiccup: keep the last known stamp */
  }
  kvStamp.set(col, { v, checked: Date.now() });
  return Math.max(local, v);
}

/** Drop cached public reads of these collections (this isolate now, other isolates via KV stamp). */
export async function invalidateCollections(cols: string[], shared = true): Promise<void> {
  const now = Date.now();
  for (const c of cols) localStamp.set(c, now);
  for (const [k, e] of mem) if (cols.includes(e.col)) mem.delete(k);
  if (!shared) return;
  const store = kv();
  if (!store) return;
  await Promise.all(
    cols.map((c) => store.put(`inv:${c}`, String(now)).catch((err) => console.warn("cache stamp:", err?.message ?? err))),
  );
}

function remember(key: string, entry: Entry) {
  if (mem.size >= MAX_ENTRIES) mem.delete(mem.keys().next().value as string);
  mem.set(key, entry);
}

/** `shared:false` keeps tiny single-document reads in memory only, so they never spend Workers KV's 1 000 writes/day. */
async function cachedRead<T>(col: string, keyParts: unknown, fetcher: () => Promise<T>, shared = true): Promise<T> {
  const started = Date.now();
  const key = await digest(`projected3:${projectId()}:${col}|${JSON.stringify(keyParts)}`);
  const store = kv();
  const useKv = shared && store !== null;
  const ttl = TTL_MS[col] ?? DEFAULT_TTL_MS;
  const fresh = async (e: Entry | undefined) =>
    e !== undefined && Date.now() - e.at < ttl && e.at >= (await stampFor(col, store));

  const m = mem.get(key);
  if (await fresh(m)) return structuredClone(m!.data) as T;

  const requestKey=key+":"+(localStamp.get(col)??0);
  const running = inflight.get(requestKey);
  if (running) return structuredClone(await running) as T;

  const job = (async (): Promise<T> => {
    let stale: Entry | undefined = m;
    if (store && useKv) {
      try {
        const hit = (await store.get(`d:${key}`, "json")) as Entry | null;
        if (hit && hit.col === col) {
          if (await fresh(hit)) {
            remember(key, hit);
            return hit.data as T;
          }
          if (!stale || hit.at > stale.at) stale = hit;
        }
      } catch (err) {
        unstable_rethrow(err);
        /* KV unavailable: fall through to Firestore */
      }
    }
    try {
      if (Date.now() < blockedUntil) throw new FirestoreError(429, "Too Many Requests (backing off)");
      const data = await fetcher();
      if (data !== null && started >= (localStamp.get(col) ?? 0)) {
        const entry: Entry = { col, at: started, data };
        remember(key, entry);
        if (store && useKv) {
          await store
            .put(`d:${key}`, JSON.stringify(entry), { expirationTtl: Math.ceil(STALE_MAX_MS / 1000) })
            .catch(() => {});
        }
      }
      return data;
    } catch (err) {
      unstable_rethrow(err);
      if (err instanceof FirestoreError && err.status === 429) blockedUntil = Date.now() + BACKOFF_MS;
      if (stale && col in TTL_MS && stale.at >= await stampFor(col, store) && Date.now() - stale.at < STALE_MAX_MS) {
        console.warn(`serving stale ${col} read:`, err instanceof Error ? err.message : err);
        return stale.data as T;
      }
      throw err;
    }
  })().finally(() => inflight.delete(requestKey));

  inflight.set(requestKey, job);
  return structuredClone(await job) as T;
}

// ---------------------------------------------------------------------------
// Reads (shared by publicDb and adminDb)
// ---------------------------------------------------------------------------
function readApi(admin: boolean) {
  const run = <T>(col: string, key: unknown, fn: () => Promise<T>, shared = true) => (admin ? fn() : cachedRead(col, key, fn, shared));
  return {
    get<T = Any>(col: string, id: string): Promise<Doc<T> | null> {
      return run(col, ["get", id], async () => {
        if (!id || id.includes("/") || id === "." || id === "..") return null;
        const res = await call(admin, "GET", `/${col}/${encodeURIComponent(id)}`);
        if (res.status === 404) return null;
        return decodeDocument<T>((await (await ok(res)).json()) as { name: string; fields?: Record<string, FsValue> });
      }, false);
    },

    list<T = Any>(col: string, opts: QueryOptions = {}): Promise<Array<Doc<T>>> {
      return run(col, ["list", opts], async () => {
        const res = await ok(await call(admin, "POST", ":runQuery", { structuredQuery: buildStructuredQuery(col, opts,projectId()) }));
        const rows = (await res.json()) as Array<{ document?: { name: string; fields?: Record<string, FsValue> } }>;
        return rows.filter((r) => r.document).map((r) => decodeDocument<T>(r.document!));
      }, opts.limit !== 1);
    },

    count(col: string, opts: Pick<QueryOptions, "where"> = {}): Promise<number> {
      return run(col, ["count", opts], async () => {
        const res = await ok(
          await call(admin, "POST", ":runAggregationQuery", {
            structuredAggregationQuery: {
              structuredQuery: buildStructuredQuery(col, opts),
              aggregations: [{ alias: "n", count: {} }],
            },
          }),
        );
        const rows = (await res.json()) as Array<{ result?: { aggregateFields?: { n?: { integerValue?: string } } } }>;
        return Number(rows[0]?.result?.aggregateFields?.n?.integerValue ?? 0);
      });
    },

    /** Missing documents are omitted from the result. */
    getMany<T = Any>(col: string, ids: string[]): Promise<Array<Doc<T>>> {
      const unique = [...new Set(ids.filter(Boolean))].sort();
      if (!unique.length) return Promise.resolve([]);
      return run(col, ["getMany", unique], async () => {
        const out: Array<Doc<T>> = [];
        for (let i = 0; i < unique.length; i += 300) {
          const res = await ok(
            await call(admin, "POST", ":batchGet", { documents: unique.slice(i, i + 300).map((id) => docName(col, id)) }),
          );
          const rows = (await res.json()) as Array<{ found?: { name: string; fields?: Record<string, FsValue> } }>;
          for (const r of rows) if (r.found) out.push(decodeDocument<T>(r.found));
        }
        return out;
      });
    },
  };
}

// ---------------------------------------------------------------------------
// Writes (admin only; never cached)
// ---------------------------------------------------------------------------
type Write = Record<string, unknown>;
export type BatchOp = {version?:string} & (
  | { op: "create" | "set" | "update" | "upsert"; col: string; id: string; data: Any }
  | { op: "delete"; col: string; id: string });

function writeFor(o: BatchOp): Write {
  const name = docName(o.col, o.id);
  if (o.op === "delete") return { delete: name,...(o.version?{currentDocument:{updateTime:o.version}}:{}) };
  const update = { name, fields: encodeFields(o.data) };
  switch (o.op) {
    case "create":
      return { update, currentDocument: { exists: false } };
    case "set":
      return { update };
    case "update":
      return { update, updateMask: { fieldPaths: updateMask(o.data) }, currentDocument: o.version?{updateTime:o.version}:{ exists: true } };
    case "upsert":
      return { update, updateMask: { fieldPaths: updateMask(o.data) } };
  }
}

async function commit(writes: Write[]): Promise<void> {
  await ok(await call(true, "POST", ":commit", { writes }));
}

/** Auto id like the Firestore SDKs (20 chars). */
function newId(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** This isolate's cached public reads must not outlive our own write. */
const published = new Set(["articles","events","userProfiles","districts","categories","subcategories","destinations","destinationGallery","destinationPhotos","hotels","restaurants"]);
const touched = async (...cols: string[]) => {
  const relevant=cols.filter(col=>published.has(col));
  if(relevant.length) await invalidateCollections(relevant);
};

const writeApi = {
  /** Carry read versions into a batch so the daily job cannot overwrite a simultaneous admin edit. */
  async listVersioned<T>(col:string,opts:QueryOptions) {
    const res = await ok(await call(true,"POST",":runQuery",{structuredQuery:buildStructuredQuery(col,opts,projectId())}));
    const rows: Array<{document?:{name:string;fields?: Record<string,FsValue>;updateTime:string}}> = await res.json();
    return rows.flatMap(({document})=>{
      if(!document) return [];
      if(!document.updateTime) throw Error("Missing document version");
      return [{row:decodeDocument<T>(document),version:document.updateTime}];
    });
  },
  async versioned(col:string,id:string) {
    docName(col,id);
    const res=await call(true,"GET",`/${col}/${encodeURIComponent(id)}`);
    if(res.status===404)return null;
    const doc=await (await ok(res)).json();
    if(!doc.updateTime)throw Error("Missing document version");
    return {row:decodeDocument<Any>(doc),version:String(doc.updateTime)};
  },
  async eraseArchivedMessages(cid:string,uid:string){
    if(!/^[A-Za-z0-9_-]{1,300}$/.test(cid))throw Error("Unexpected thread ID");
    const result=await ok(await call(true,"POST","/conversations/"+cid+":runQuery",{
      structuredQuery:buildStructuredQuery("messages",{where:[["sender_id","==",uid]],select:["sender_id"],limit:25})
    }));
    const docs=(await result.json()).flatMap((item:Any)=>item.document?[item.document]:[]);
    if(docs.length)await commit(docs.map((d:Any)=>({delete:d.name,currentDocument:{updateTime:d.updateTime}})));
    return docs.length;
  },
  /** Fails with FirestoreError 409 if `id` already exists. Returns the id. */
  async create(col: string, data: Any, id: string = newId()): Promise<string> {
    await commit([writeFor({ op: "create", col, id, data })]);
    await touched(col);
    return id;
  },
  /** Replace the whole document. */
  async set(col: string, id: string, data: Any): Promise<void> {
    await commit([writeFor({ op: "set", col, id, data })]);
    await touched(col);
  },
  /** Merge fields; fails with 404 if the document does not exist. */
  async update(col: string, id: string, data: Any): Promise<void> {
    await commit([writeFor({ op: "update", col, id, data })]);
    await touched(col);
  },
  /** Merge fields, creating the document if needed. */
  async upsert(col: string, id: string, data: Any): Promise<void> {
    await commit([writeFor({ op: "upsert", col, id, data })]);
    await touched(col);
  },
  async delete(col: string, id: string): Promise<void> {
    await commit([writeFor({ op: "delete", col, id })]);
    await touched(col);
  },
  /** Atomic server-side counter. Deliberately does not invalidate caches (view counters). */
  async increment(col: string, id: string, field: string, by = 1): Promise<void> {
    await commit([
      {
        transform: {
          document: docName(col, id),
          fieldTransforms: [{ fieldPath: field, increment: { integerValue: String(by) } }],
        },
        currentDocument: { exists: true },
      },
    ]);
  },
  /** Up to 500 writes in one atomic commit. */
  async batch(ops: BatchOp[]): Promise<void> {
    if (!ops.length) return;
    await commit(ops.map(writeFor));
    await touched(...new Set(ops.map((o) => o.col)));
  },
};

function project(col:string,opts:QueryOptions){
 const gate=gates[col];
 if(!Object.hasOwn(fields,col)||gate&&!opts.where?.some(([k,op,v])=>k===gate[0]&&op==="=="&&v===gate[1]))throw new FirestoreError(403,"Not public");
 const select=fields[col].filter(k=>!opts.select||opts.select.includes(k));
 if(!select.length)throw new FirestoreError(403,"Invalid projection");
 return {...opts,select};
}
const privateReads=readApi(true);
// Cache only the boolean locally. Admin settings and job metadata stay private.
export async function programmePending(source:string): Promise<boolean> {
   return cachedRead("events",["programmePending",source],async()=>{
     const state=await privateReads.getMany("eventAutomation",["settings","run"]);
     const settings=state.find(d=>d.id==="settings");
     const run=state.find(d=>d.id==="run");
     return settings?.enabled!==false && (!settings?.sources || (Array.isArray(settings.sources) && settings.sources.includes(source))) && !run?.committeeSyncedAt;
   },false);
}
export const publicDb={
 async list<T=Any>(col:string,opts:QueryOptions={}){
  const options=project(col,opts);
  return cachedRead(col,["list",options],()=>privateReads.list<T>(col,options),options.limit!==1);
 },
 async count(col:string,opts:Pick<QueryOptions,"where">={}){
  project(col,opts);
  return cachedRead(col,["count",opts],()=>privateReads.count(col,opts));
 },
 async getMany<T=Any>(col:string,ids:string[]){
  const allowed=project(col,{}).select;
  const keys=[...new Set(ids.filter(Boolean))].sort();
  return cachedRead(col,["cards",keys],async()=> (await privateReads.getMany(col,keys)).map(row=>Object.fromEntries(Object.entries(row).filter(([k])=>k==="id"||allowed.includes(k))) as Doc<T>),false);
 },
 async get<T=Any>(col:string,id:string):Promise<Doc<T>|null>{return (await publicDb.getMany<T>(col,[id]))[0]??null;}
};
export const adminDb = { ...readApi(true), ...writeApi };
