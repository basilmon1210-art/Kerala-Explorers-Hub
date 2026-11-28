import { adminDb } from "@/lib/firebase/firestore";

export interface PersonBrief {
  id: string;
  full_name: string | null;
  username: string | null;
  email: string | null;
  avatar_url: string | null;
}

/**
 * Looks up display info for many users in two batched reads (staff/admin
 * views only — includes email). Missing users map to a bare id.
 */
export async function personBriefs(ids: Array<string | null | undefined>): Promise<Map<string, PersonBrief>> {
  const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  const [profiles, accounts] = await Promise.all([
    adminDb.getMany<Record<string, any>>("userProfiles", unique),
    adminDb.getMany<Record<string, any>>("users", unique),
  ]);
  const p = new Map(profiles.map((d) => [d.id, d]));
  const a = new Map(accounts.map((d) => [d.id, d]));
  return new Map(
    unique.map((id) => [
      id,
      {
        id,
        full_name: p.get(id)?.full_name ?? null,
        username: p.get(id)?.username ?? null,
        email: a.get(id)?.email ?? null,
        avatar_url: p.get(id)?.avatar_url ?? null,
      },
    ]),
  );
}

/** Generic id -> doc map from one collection. */
export async function mapById<T = Record<string, any>>(col: string, ids: Array<string | null | undefined>) {
  const docs = await adminDb.getMany<T>(col, ids.filter((x): x is string => Boolean(x)));
  return new Map(docs.map((d) => [d.id, d]));
}

export const nowIso = () => new Date().toISOString();

/** Attach `{ full_name, email }` under `as` for each row's `key` user id. */
export async function withPerson<T extends Record<string, any>>(
  rows: T[],
  key: keyof T & string,
  as: string,
): Promise<Array<T & Record<string, any>>> {
  const people = await personBriefs(rows.map((r) => r[key] as string | null));
  return rows.map((r) => {
    const p = r[key] ? people.get(r[key] as string) : null;
    return { ...r, [as]: p ? { id: p.id, full_name: p.full_name, email: p.email, username: p.username } : null };
  });
}
