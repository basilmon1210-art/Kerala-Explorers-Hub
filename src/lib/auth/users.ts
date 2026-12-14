import { adminDb, FirestoreError } from "@/lib/firebase/firestore";
import type { Profile } from "@/types/entities";

/**
 * User data is split across three collections on purpose:
 *  - users/{uid}         private account data (email, phone, location)
 *  - userProfiles/{uid}  PUBLIC display data (name, avatar, bio) — shown beside comments
 *  - roles/{uid}         authorization (role, status, super-admin). Written ONLY by the
 *                        server (service account); clients can never grant themselves a role.
 */

export async function ensureUserDocs(user: { uid: string; email?: string; name?: string; picture?: string }): Promise<void> {
  const now = new Date().toISOString();
  try {
    await adminDb.batch([
      {
        op: "create",
        col: "roles",
        id: user.uid,
        data: {
          role: "user",
          status: "active",
          is_super_admin: false,
          promoted_by: null,
          promoted_at: null,
          created_at: now,
        },
      },
      {
        op: "create",
        col: "users",
        id: user.uid,
        data: {
          email: user.email ?? null,
          phone: null,
          country: null,
          state: null,
          district: null,
          created_at: now,
          updated_at: now,
          last_login: now,
        },
      },
      {
        op: "create",
        col: "userProfiles",
        id: user.uid,
        data: { full_name: user.name ?? null, username: null, avatar_url: user.picture ?? null, bio: null, updated_at: now },
      },
    ]);
  } catch (err) {
    if (err instanceof FirestoreError && [400, 409].includes(err.status) && (await adminDb.get("roles", user.uid))) return;
    throw err;
  }
}

/** Assembles the legacy `Profile` shape from the three collections. */
export async function loadProfile(uid: string): Promise<Profile | null> {
  const [account, pub, role] = await Promise.all([
    adminDb.get<Record<string, any>>("users", uid),
    adminDb.get<Record<string, any>>("userProfiles", uid),
    adminDb.get<Record<string, any>>("roles", uid),
  ]);
  if (!role) return null;
  return {
    id: uid,
    email: account?.email ?? null,
    full_name: pub?.full_name ?? null,
    username: pub?.username ?? null,
    avatar_url: pub?.avatar_url ?? null,
    bio: pub?.bio ?? null,
    phone: account?.phone ?? null,
    country: account?.country ?? null,
    state: account?.state ?? null,
    district: account?.district ?? null,
    role: role.role ?? "user",
    status: role.status ?? "active",
    is_super_admin: role.is_super_admin === true,
    promoted_by: role.promoted_by ?? null,
    promoted_at: role.promoted_at ?? null,
    created_at: account?.created_at ?? role.created_at ?? "",
    updated_at: account?.updated_at ?? "",
    last_login: account?.last_login ?? null,
  };
}

/** All accounts merged into `Profile`s (admin-scale; staff views only). */
export async function listProfiles(options:import("../firebase/codec").QueryOptions={}): Promise<Profile[]> {
  const accounts = await adminDb.list<Record<string, any>>("users",{...options,select:["email","created_at","updated_at","last_login","phone","country","state","district"]});
  const ids = accounts.map((a) => a.id);
  const [roles, pubs] = await Promise.all([
    adminDb.getMany<Record<string, any>>("roles", ids),
    adminDb.getMany<Record<string, any>>("userProfiles", ids),
  ]);
  const roleBy = new Map(roles.map((r) => [r.id, r]));
  const pubBy = new Map(pubs.map((p) => [p.id, p]));
  return accounts
    .map((a) => {
      const r = roleBy.get(a.id);
      const p = pubBy.get(a.id);
      return {
        id: a.id,
        email: a.email ?? null,
        full_name: p?.full_name ?? null,
        username: p?.username ?? null,
        avatar_url: p?.avatar_url ?? null,
        bio: p?.bio ?? null,
        phone: a.phone ?? null,
        country: a.country ?? null,
        state: a.state ?? null,
        district: a.district ?? null,
        role: r?.role ?? "user",
        status: r?.status ?? "active",
        is_super_admin: r?.is_super_admin === true,
        promoted_by: r?.promoted_by ?? null,
        promoted_at: r?.promoted_at ?? null,
        created_at: a.created_at ?? "",
        updated_at: a.updated_at ?? "",
        last_login: a.last_login ?? null,
      } as Profile;
    })
    .sort((x, y) => y.created_at.localeCompare(x.created_at)||(x.id<y.id?1:-1));
}
