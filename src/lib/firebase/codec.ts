/**
 * Pure Firestore REST helpers: value encoding/decoding and structured-query
 * building. No I/O, so they are unit-tested in tests/codec.test.ts.
 */

export type FsValue = Record<string, unknown>;
export type Doc<T = Record<string, unknown>> = T & { id: string };

export type WhereOp =
  | "=="
  | "!="
  | "<"
  | "<="
  | ">"
  | ">="
  | "in"
  | "not-in"
  | "array-contains"
  | "array-contains-any";

export type Where = [field: string, op: WhereOp, value: unknown];

export interface QueryOptions {
  where?: Where[];
  orderBy?: Array<[field: string, dir?: "asc" | "desc"]>;
  limit?: number;
  offset?: number;
  /** Projection: only return these fields (keeps cached payloads small). */
  select?: string[];
  /** Cursor: the orderBy field values of the last document of the previous page. */
  startAfter?: unknown[];
}

export function encodeValue(v: unknown): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return { nullValue: null };
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === "string") return { stringValue: v };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encodeValue) } };
  if (typeof v === "object") return { mapValue: { fields: encodeFields(v as Record<string, unknown>) } };
  return { nullValue: null };
}

export function encodeFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const out: Record<string, FsValue> = {};
  for (const [k, val] of Object.entries(obj)) {
    if (val !== undefined) out[k] = encodeValue(val);
  }
  return out;
}

export function decodeValue(v: FsValue): unknown {
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("stringValue" in v) return v.stringValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("referenceValue" in v) return v.referenceValue;
  if ("geoPointValue" in v) return v.geoPointValue;
  if ("arrayValue" in v) {
    const vals = (v.arrayValue as { values?: FsValue[] }).values ?? [];
    return vals.map(decodeValue);
  }
  if ("mapValue" in v) {
    return decodeFields((v.mapValue as { fields?: Record<string, FsValue> }).fields ?? {});
  }
  return null;
}

export function decodeFields(fields: Record<string, FsValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(fields)) out[k] = decodeValue(val);
  return out;
}

/** REST document -> `{ id, ...fields }`. */
export function decodeDocument<T>(doc: {
  name: string;
  fields?: Record<string, FsValue>;
}): Doc<T> {
  const id = doc.name.slice(doc.name.lastIndexOf("/") + 1);
  return { ...decodeFields(doc.fields ?? {}), id } as Doc<T>;
}

const OPS: Record<WhereOp, string> = {
  "==": "EQUAL",
  "!=": "NOT_EQUAL",
  "<": "LESS_THAN",
  "<=": "LESS_THAN_OR_EQUAL",
  ">": "GREATER_THAN",
  ">=": "GREATER_THAN_OR_EQUAL",
  in: "IN",
  "not-in": "NOT_IN",
  "array-contains": "ARRAY_CONTAINS",
  "array-contains-any": "ARRAY_CONTAINS_ANY",
};

const SIMPLE_PATH = /^[A-Za-z_][A-Za-z_0-9]*$/;
/** Quote a field path segment when it is not a plain identifier. */
export function fieldPath(path: string): string {
  return path
    .split(".")
    .map((seg) => (seg === "__name__" || SIMPLE_PATH.test(seg) ? seg : `\`${seg.replace(/`/g, "\\`")}\``))
    .join(".");
}

function filterFor([field, op, value]: Where) {
  if(value===null && (op==="=="||op==="!="))return {unaryFilter:{field:{fieldPath:fieldPath(field)},op:op==="=="?"IS_NULL":"IS_NOT_NULL"}};
  return {
    fieldFilter: {
      field: { fieldPath: fieldPath(field) },
      op: OPS[op],
      value: encodeValue(value),
    },
  };
}

export function buildStructuredQuery(collection: string, opts: QueryOptions = {},project="") {
  const q: Record<string, unknown> = { from: [{ collectionId: collection }] };
  const filters = (opts.where ?? []).map(filterFor);
  if (filters.length === 1) q.where = filters[0];
  else if (filters.length > 1) q.where = { compositeFilter: { op: "AND", filters } };

  const order = opts.orderBy ?? [];
  if (order.length) {
    q.orderBy = order.map(([f, dir]) => ({
      field: { fieldPath: fieldPath(f) },
      direction: dir === "desc" ? "DESCENDING" : "ASCENDING",
    }));
  }
  if (opts.select?.length) {
    q.select = { fields: opts.select.map((f) => ({ fieldPath: fieldPath(f) })) };
  }
  if (opts.startAfter?.length) {
    q.startAt = { values: opts.startAfter.map((v,i)=>{
 if(order[i]?.[0]!=="__name__")return encodeValue(v);
 if(!project||typeof v!=="string"||!v||v.includes("/")||v.length>1500)throw Error("Invalid cursor");
 return {referenceValue:"projects/"+project+"/databases/(default)/documents/"+collection+"/"+v};
}), before: false };
  }
  if (opts.offset) q.offset = opts.offset;
  if (opts.limit) q.limit = opts.limit;
  return q;
}

/** updateMask for a merge write of the given top-level keys. */
export function updateMask(data: Record<string, unknown>): string[] {
  return Object.keys(data)
    .filter((k) => data[k] !== undefined)
    .map(fieldPath);
}
