// Minimal parser for the VALUES tuples in the old Supabase seed SQL.
// Handles: 'strings' with '' escapes, numbers, null/true/false, array[...], -- comments.

export function parseTuples(sql, from = 0) {
  let i = from;
  const n = sql.length;
  const tuples = [];

  const skipWs = () => {
    for (;;) {
      while (i < n && /\s/.test(sql[i])) i++;
      if (sql[i] === "-" && sql[i + 1] === "-") {
        while (i < n && sql[i] !== "\n") i++;
        continue;
      }
      break;
    }
  };

  function value() {
    skipWs();
    const c = sql[i];
    if (c === "'") {
      let out = "";
      i++;
      for (;;) {
        if (i >= n) throw new Error("Unterminated string");
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") { out += "'"; i += 2; continue; }
          i++;
          return out;
        }
        out += sql[i++];
      }
    }
    if (/array\s*\[/i.test(sql.slice(i, i + 12))) {
      i = sql.indexOf("[", i) + 1;
      const arr = [];
      for (;;) {
        skipWs();
        if (sql[i] === "]") { i++; return arr; }
        if (sql[i] === ",") { i++; continue; }
        arr.push(value());
      }
    }
    const m = /^(null|true|false|-?\d+(?:\.\d+)?)/i.exec(sql.slice(i, i + 40));
    if (!m) throw new Error(`Unexpected token at ${i}: ${sql.slice(i, i + 30)}`);
    i += m[0].length;
    const t = m[0].toLowerCase();
    return t === "null" ? null : t === "true" ? true : t === "false" ? false : Number(t);
  }

  for (;;) {
    skipWs();
    if (i >= n) break;
    const c = sql[i];
    if (c === ",") { i++; continue; }
    if (c === "(") {
      i++;
      const row = [];
      for (;;) {
        skipWs();
        if (sql[i] === ")") { i++; break; }
        if (sql[i] === ",") { i++; continue; }
        row.push(value());
      }
      tuples.push(row);
      continue;
    }
    break; // `)` of `(values`, `;`, or `as v(...)`
  }
  return { tuples, end: i };
}

const idx = (sql, re, from = 0) => {
  const m = re.exec(sql.slice(from));
  return m ? { at: from + m.index, len: m[0].length } : null;
};

/** `insert into public.X (cols) values (...), (...);` → rows as objects. */
export function parseSimpleInsert(sql, table) {
  const head = new RegExp(`insert\\s+into\\s+public\\.${table}\\s*\\(([^)]*)\\)\\s*values`, "i");
  const m = head.exec(sql);
  if (!m) return [];
  const cols = m[1].split(",").map((s) => s.trim());
  const { tuples } = parseTuples(sql, m.index + m[0].length);
  return tuples.map((t) => Object.fromEntries(cols.map((c, k) => [c, t[k]])));
}

/** `select ... from (values (...)) as v(cols) ...` → rows as objects. */
export function parseValuesAlias(sql, startAt = 0) {
  const out = [];
  let from = startAt;
  for (;;) {
    const v = idx(sql, /from\s*\(\s*values/i, from);
    if (!v) break;
    const { tuples, end } = parseTuples(sql, v.at + v.len);
    const alias = /\)\s*as\s+v\s*\(([^)]*)\)/i.exec(sql.slice(end));
    if (!alias) throw new Error("Missing `as v(...)` column list");
    const cols = alias[1].split(",").map((s) => s.trim());
    for (const t of tuples) out.push(Object.fromEntries(cols.map((c, k) => [c, t[k]])));
    from = end + alias[0].length;
  }
  return out;
}
