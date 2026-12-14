import { getAccessToken, projectId } from "./token.ts";

/**
 * Supabase Third-Party Auth needs `role: "authenticated"` inside the Firebase ID token (Firebase tokens have no `role`;
 * without it Supabase treats the request as `anon`). The officially documented ways are Auth blocking functions (need
 * Identity Platform => billing) or the Admin SDK. We use the Admin REST API with the existing service account: free, and
 * it only ADDS a custom claim — UIDs, passwords and providers are untouched. Existing claims are preserved (merge).
 * Called lazily by /api/auth/claims the first time a user opens chat; the browser then force-refreshes its ID token.
 */
const base = () => `https://identitytoolkit.googleapis.com/v1/projects/${projectId()}`;

export async function idt(path: string, body: unknown): Promise<any> {
  // The isolated E2E fixture exposes only loopback endpoints and never receives production tokens.
  const fixture =
    projectId() === "test" &&
    process.env.FIRESTORE_EMULATOR_HOST === "127.0.0.1:8099" &&
    process.env.FIREBASE_CLIENT_EMAIL === "t@test.iam";

  const res = await fetch(`${fixture ? "http://127.0.0.1:8099" : base()}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${fixture ? "test" : await getAccessToken()}` },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok && path === "accounts:delete" && (await res.clone().json()).error?.message === "USER_NOT_FOUND") return {};
  if (!res.ok) throw new Error(`${path} failed (${res.status})`);
  return res.json();
}

/** Returns true if the claim had to be added. */
export async function ensureRoleClaim(uid: string, authTime: number): Promise<boolean> {
  const found = await idt("accounts:lookup", { localId: [uid] });
  const account = found.users?.[0];
  if (!account || account.localId !== uid || account.disabled || Number(account.validSince ?? 0) > authTime)
    throw new Error("Expired session");
  const raw = found?.users?.[0]?.customAttributes;
  const claims: Record<string, unknown> = raw ? JSON.parse(raw) : {};
  if (claims.role === "authenticated") return false;
  if (claims.role) throw new Error("Conflicting custom role");
  claims.role = "authenticated";
  await idt("accounts:update", { localId: uid, customAttributes: JSON.stringify(claims) });
  return true;
}

// A successful check caches only the revocation threshold for one minute per isolate.
const validSince = new Map<string, { until: number; threshold: number }>();
export async function accountCurrent(uid: string, authTime: number) {
  const cached = validSince.get(uid);
  if (cached && cached.until > Date.now()) return authTime >= cached.threshold;
  const user = (await idt("accounts:lookup", { localId: [uid] })).users?.[0];
  if (!user || user.localId !== uid || user.disabled) return false;
  const threshold = Number(user.validSince ?? 0);
  if (validSince.size >= 1024) validSince.delete(validSince.keys().next().value!);
  validSince.set(uid, { until: Date.now() + 60000, threshold });
  return authTime >= threshold;
}
