import { buildStructuredQuery, decodeDocument, encodeFields, updateMask } from "./codec";
import type { Doc, QueryOptions } from "./codec";
import { getAccessToken, projectId } from "./token";

export type { Doc, QueryOptions, Where } from "./codec";

/**
 * Firestore access over the REST API (server only).
 *
 * Two modes:
 *  - `publicDb`: NO credentials. Subject to Firestore Security Rules, so it
 *    can only read what the rules expose to the world (published content).
 *    Responses opt into the Next.js Data Cache, tagged per collection, so
 *    public pages are fast and admin edits can invalidate them by tag.
 *  - `adminDb`: service-account credentials. Bypasses Security Rules; ONLY
 *    call from code that has already authorised the caller (requireRole etc.).
 *    Never cached.
 */

export const PUBLIC_REVALIDATE_SECONDS = 300;
export const collectionTag = (c: string) => `fs:${c}`;

function baseUrl(): string {
  const emu = process.env.FIRESTORE_EMULATOR_HOST;
  const root = emu ? `http://${emu}` : "https://firestore.googleapis.com";
  return `${root}/v1/projects/${projectId()}/databases/(default)/documents`;
}

export class FirestoreError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "FirestoreError";
  }
}

type Mode = "public" | "admin";

async function call(
  mode: Mode,
  method: "GET" | "POST",
  path: string,
  body: unknown,
  tags: string[],
): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (mode === "admin") {
    headers.Authorization = `Bearer ${process.env.FIRESTORE_EMULATOR_HOST ? "owner" : await getAccessToken()}`;
  }
  const init: RequestInit & { next?: { revalidate: number; tags: string[] } } = {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  if (mode === "public" && tags.length) {
    init.next = { revalidate: PUBLIC_REVALIDATE_SECONDS, tags };
  } else {
    init.cache = "no-store";
  }
  return fetch(`${baseUrl()}${path}`, init);
}

async function fail(res: Response): Promise<never> {
  let msg = res.statusText;
  try {
    const j = (await res.json()) as { error?: { message?: string } };
    msg = j.error?.message ?? msg;
  } catch {
    /* non-JSON error body */
  }
  throw new FirestoreError(res.status, msg);
}

function makeDb(mode: Mode) {
  const tagsFor = (c: string) => (mode === "public" ? [collectionTag(c)] : []);

  async function get<T = Record<string, unknown>>(col: string, id: string): Promise<Doc<T> | null> {
    const res = await call(mode, "GET", `/${col}/${encodeURIComponent(id)}`, undefined, tagsFor(col));
    if (res.status === 404) return null;
    if (!res.ok) return fail(res);
    return decodeDocument<T>(await res.json());
  }

  async function list<T = Record<string, unknown>>(
    col: string,
    opts: QueryOptions = {},
  ): Promise<Doc<T>[]> {
    const res = await call(
      mode,
      "POST",
      ":runQuery",
      { structuredQuery: buildStructuredQuery(col, opts) },
      tagsFor(col),
    );
    if (!res.ok) return fail(res);
    const rows = (await res.json()) as Array<{ document?: { name: string; fields?: never } }>;
    return rows.filter((r) => r.document).map((r) => decodeDocument<T>(r.document!));
  }

  async function count(col: string, opts: Pick<QueryOptions, "where"> = {}): Promise<number> {
    const res = await call(
      mode,
      "POST",
      ":runAggregationQuery",
      {
        structuredAggregationQuery: {
          structuredQuery: buildStructuredQuery(col, opts),
          aggregations: [{ alias: "n", count: {} }],
        },
      },
      tagsFor(col),
    );
    if (!res.ok) return fail(res);
    const rows = (await res.json()) as Array<{
      result?: { aggregateFields: { n: { integerValue: string } } };
    }>;
    return Number(rows[0]?.result?.aggregateFields.n.integerValue ?? 0);
  }

  /** Fetch many docs by id in one round trip. Missing ids are omitted. */
  async function getMany<T = Record<string, unknown>>(col: string, ids: string[]): Promise<Doc<T>[]> {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return [];
    const out: Doc<T>[] = [];
    // batchGet accepts many names; chunk to stay well inside request limits.
    for (let i = 0; i < unique.length; i += 100) {
      const chunk = unique.slice(i, i + 100);
      const prefix = `projects/${projectId()}/databases/(default)/documents/${col}/`;
      const res = await call(
        mode,
        "POST",
        ":batchGet",
        { documents: chunk.map((id) => prefix + id) },
        tagsFor(col),
      );
      if (!res.ok) return fail(res);
      const rows = (await res.json()) as Array<{ found?: { name: string; fields?: never } }>;
      for (const r of rows) if (r.found) out.push(decodeDocument<T>(r.found));
    }
    return out;
  }

  return { get, list, count, getMany };
}

export const publicDb = makeDb("public");

// ---------------------------------------------------------------------------
// Admin (service account) — reads + writes
// ---------------------------------------------------------------------------

export function newId(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

type Write = Record<string, unknown>;

const docName = (col: string, id: string) =>
  `projects/${projectId()}/databases/(default)/documents/${col}/${id}`;

async function commit(writes: Write[]): Promise<void> {
  const res = await call("admin", "POST", ":commit", { writes }, []);
  if (!res.ok) await fail(res);
}

const adminRead = makeDb("admin");

export const adminDb = {
  ...adminRead,

  /** Create a document; fails if the id already exists. Returns the id. */
  async create(col: string, data: Record<string, unknown>, id: string = newId()): Promise<string> {
    await commit([
      {
        update: { name: docName(col, id), fields: encodeFields(data) },
        currentDocument: { exists: false },
      },
    ]);
    return id;
  },

  /** Create or fully replace a document. */
  async set(col: string, id: string, data: Record<string, unknown>): Promise<void> {
    await commit([{ update: { name: docName(col, id), fields: encodeFields(data) } }]);
  },

  /** Merge fields into an EXISTING document (fails if it does not exist). */
  async update(col: string, id: string, data: Record<string, unknown>): Promise<void> {
    await commit([
      {
        update: { name: docName(col, id), fields: encodeFields(data) },
        updateMask: { fieldPaths: updateMask(data) },
        currentDocument: { exists: true },
      },
    ]);
  },

  /** Merge fields, creating the document if missing. */
  async upsert(col: string, id: string, data: Record<string, unknown>): Promise<void> {
    await commit([
      {
        update: { name: docName(col, id), fields: encodeFields(data) },
        updateMask: { fieldPaths: updateMask(data) },
      },
    ]);
  },

  async delete(col: string, id: string): Promise<void> {
    await commit([{ delete: docName(col, id) }]);
  },

  /** Atomic numeric increment on a single field. */
  async increment(col: string, id: string, field: string, by = 1): Promise<void> {
    await commit([
      {
        transform: {
          document: docName(col, id),
          fieldTransforms: [{ fieldPath: field, increment: { integerValue: String(by) } }],
        },
        // A bare transform would CREATE a missing doc; require it to exist.
        currentDocument: { exists: true },
      },
    ]);
  },

  /** Several writes applied atomically. */
  async batch(
    ops: Array<
      | { op: "set"; col: string; id: string; data: Record<string, unknown> }
      | { op: "delete"; col: string; id: string }
    >,
  ): Promise<void> {
    await commit(
      ops.map((o) =>
        o.op === "set"
          ? { update: { name: docName(o.col, o.id), fields: encodeFields(o.data) } }
          : { delete: docName(o.col, o.id) },
      ),
    );
  },
};
