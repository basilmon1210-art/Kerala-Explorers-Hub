/** Pure helpers for the folder-style content manager (unit-tested). */
export const countBy = <T,>(rows: T[], key: (r: T) => string | null | undefined): Map<string, number> => {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = key(r);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
};

/** Case-insensitive "contains" over any of the given fields; empty query matches everything. */
export const matchesQuery = (q: string | undefined, ...fields: Array<string | null | undefined>): boolean => {
  const needle = (q ?? "").trim().toLowerCase();
  return !needle || fields.some((f) => (f ?? "").toLowerCase().includes(needle));
};

export function sortFolders<T extends { name: string; display_order?: number }>(rows: T[], sort: string | undefined, size: (r: T) => number): T[] {
  const by: Record<string, (a: T, b: T) => number> = {
    name: (a, b) => a.name.localeCompare(b.name),
    size: (a, b) => size(b) - size(a) || a.name.localeCompare(b.name),
    order: (a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || a.name.localeCompare(b.name),
  };
  return [...rows].sort(by[sort ?? "order"] ?? by.order);
}
