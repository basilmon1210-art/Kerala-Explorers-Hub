// TEST TOOLING ONLY — a tiny in-memory stand-in for the Firestore REST API, used by
// tests/e2e.mjs. It is NOT part of the application and is not a conformance test of real
// Firestore (e.g. it does not evaluate Security Rules).
import http from "node:http";
import { decodeFields, encodeFields } from "../../src/lib/firebase/codec.ts";

export function createMockFirestore() {
  /** @type {Map<string, Map<string, Record<string, unknown>>>} */
  const store = new Map();
  const col = (c) => store.get(c) ?? store.set(c, new Map()).get(c);
  const log = [];
  const stats = { queries: 0, docs: 0 };

  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const val = (v) => (v && typeof v === "object" ? decodeFields({ x: v }).x : v);

  function matches(doc, f) {
    if(f.unaryFilter)return doc[f.unaryFilter.field.fieldPath]===null;
    if (f.compositeFilter) return f.compositeFilter.filters.every((x) => matches(doc, x));
    const { field, op, value } = f.fieldFilter;
    const have = doc[field.fieldPath];
    const want = val(value);
    if (have === undefined) return false; // Firestore never matches a missing field
    switch (op) {
      case "EQUAL": return have === want;
      case "NOT_EQUAL": return have !== want;
      case "LESS_THAN": return have < want;
      case "LESS_THAN_OR_EQUAL": return have <= want;
      case "GREATER_THAN": return have > want;
      case "GREATER_THAN_OR_EQUAL": return have >= want;
      case "IN": return want.includes(have);
      case "ARRAY_CONTAINS": return Array.isArray(have) && have.includes(want);
      default: throw new Error(`mock: unsupported op ${op}`);
    }
  }

  function runQuery(sq) {
    const c = sq.from[0].collectionId;
    let rows = [...col(c)].map(([id, d]) => ({ id, d }));
    if (sq.where) rows = rows.filter((r) => matches(r.d, sq.where));
    for (const o of sq.orderBy ?? []) rows = rows.filter((r) => o.field.fieldPath==="__name__"||r.d[o.field.fieldPath] !== undefined);
    if (sq.orderBy?.length) {
      rows.sort((a, b) => {
        for (const o of sq.orderBy) {
          const k = o.field.fieldPath;
          const r = k==="__name__"?cmp(a.id,b.id):cmp(a.d[k], b.d[k]);
          if (r) return o.direction === "DESCENDING" ? -r : r;
        }
        return cmp(a.id, b.id);
      });
    } else rows.sort((a, b) => cmp(a.id, b.id));
    if(sq.offset)rows=rows.slice(sq.offset);
    if (sq.limit) rows = rows.slice(0, sq.limit);
    return { c, rows };
  }

  const docJson = (c, id, d, select) => {
    let data = d;
    if (select) data = Object.fromEntries(select.fields.map((f) => [f.fieldPath, d[f.fieldPath]]).filter(([, v]) => v !== undefined));
    return { updateTime:"2026-01-01T00:00:00Z",name: `projects/test/databases/(default)/documents/${c}/${id}`, fields: encodeFields(data) };
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const send = (status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
    if (url.pathname === "/certs") return send(200, certs.value ?? {});
    let body = "";
    for await (const chunk of req) body += chunk;
    const json = body ? JSON.parse(body) : undefined;
    if(url.pathname==="/accounts:lookup")return send(200,{users:[{localId:json.localId[0],validSince:"0",disabled:json.localId[0]==="disabled",customAttributes:'{"other":true}'}]});
    if(url.pathname==="/accounts:update")return send(200,{});
    if(url.pathname==="/accounts:delete")return send(200,{});
    const base = "/v1/projects/test/databases/(default)/documents";
    const rest = url.pathname.startsWith(base) ? url.pathname.slice(base.length) : null;
    if (rest === null) return send(404, { error: { message: "not found" } });
    log.push(`${req.method} ${rest}`);

    if (req.method === "GET") {
      const [, c, id] = rest.match(/^\/(.+)\/([^/]+)$/); // collection path may be nested (conversations/x/messages)
      const d = col(c).get(decodeURIComponent(id));
      return d ? send(200, docJson(c, id, d)) : send(404, { error: { message: "NOT_FOUND" } });
    }
    if (rest === ":runQuery") {
      const { c, rows } = runQuery(json.structuredQuery);
      stats.queries++; stats.docs += rows.length;
      return send(200, rows.length ? rows.map((r) => ({ document: docJson(c, r.id, r.d, json.structuredQuery.select), readTime: "t" })) : [{ readTime: "t" }]);
    }
    if (rest === ":runAggregationQuery") {
      const { rows } = runQuery(json.structuredAggregationQuery.structuredQuery);
      return send(200, [{ result: { aggregateFields: { n: { integerValue: String(rows.length) } } }, readTime: "t" }]);
    }
    if (rest === ":batchGet") {
      return send(200, json.documents.map((name) => {
        const [, c, id] = name.split("/documents/")[1].match(/(.+)\/([^/]+)$/);
        const d = col(c).get(id);
        return d ? { found: docJson(c, id, d), readTime: "t" } : { missing: name, readTime: "t" };
      }));
    }
    if (rest === ":commit") {
      for (const w of json.writes) {
        if (w.delete) {
          const [, c, id] = w.delete.split("/documents/")[1].match(/(.+)\/([^/]+)$/);
          col(c).delete(id);
        } else if (w.update) {
          const [, c, id] = w.update.name.split("/documents/")[1].match(/(.+)\/([^/]+)$/);
          const exists = col(c).has(id);
          if (w.currentDocument?.exists === false && exists) return send(409, { error: { message: "ALREADY_EXISTS" } });
          if (w.currentDocument?.exists === true && !exists) return send(404, { error: { message: "NOT_FOUND" } });
          const incoming = decodeFields(w.update.fields ?? {});
          const next = w.updateMask ? { ...(col(c).get(id) ?? {}) } : {};
          if (w.updateMask) for (const k of w.updateMask.fieldPaths) next[k.replace(/`/g, "")] = incoming[k.replace(/`/g, "")];
          else Object.assign(next, incoming);
          col(c).set(id, next);
        } else if (w.transform) {
          const [, c, id] = w.transform.document.split("/documents/")[1].match(/(.+)\/([^/]+)$/);
          if (w.currentDocument?.exists && !col(c).has(id)) return send(404, { error: { message: "NOT_FOUND" } });
          const d = col(c).get(id) ?? {};
          for (const t of w.transform.fieldTransforms) d[t.fieldPath] = (d[t.fieldPath] ?? 0) + Number(t.increment.integerValue);
          col(c).set(id, d);
        }
      }
      return send(200, { writeResults: json.writes.map(() => ({})), commitTime: "t" });
    }
    return send(400, { error: { message: `mock: unsupported ${rest}` } });
  });

  const certs = { value: null };
  return {
    server, store, log, certs, stats,
    put: (c, id, data) => col(c).set(id, data),
    get: (c, id) => col(c).get(id),
    all: (c) => [...col(c)].map(([id, d]) => ({ id, ...d })),
    listen: (port) => new Promise((r) => server.listen(port, "127.0.0.1", r)),
    close: () => new Promise((r) => server.close(r)),
  };
}
