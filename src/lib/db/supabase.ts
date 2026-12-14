import { FirestoreError } from "./errors.ts";
const TIMEOUT_MS = 8_000;
export const supabaseUrl = () => (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
const secretKey = () => process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export async function sbCall(
  method: string,
  path: string,
  init: { query?: URLSearchParams; body?: unknown; prefer?: string[]; headers?: Record<string, string> } = {},
): Promise<Response> {
  const base = supabaseUrl();
  const key = secretKey();
  if (!base || !key) throw new FirestoreError(503, "Supabase server credentials are not configured");
  const headers: Record<string, string> = {
    apikey: key,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...init.headers,
  };
  // Legacy JWT keys are also sent as a bearer token; new `sb_…` keys are opaque and must only go in `apikey`.
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  if (init.prefer?.length) headers.Prefer = init.prefer.join(",");
  const qs = init.query?.toString();
  let res: Response;
  try {
    res = await fetch(`${base}/rest/v1/${path}${qs ? `?${qs}` : ""}`, {
      method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new FirestoreError(504, `Supabase request failed: ${err instanceof Error ? err.message : "network error"}`);
  }
  if (res.ok) return res;
  let msg = res.statusText || `HTTP ${res.status}`;
  let code = "";
  try {
    const j = (await res.json()) as { message?: string; code?: string };
    msg = j.message ?? msg;
    code = j.code ?? "";
  } catch {
    /* non-JSON error body */
  }
  // 23505 unique_violation  -> "already exists" (409), exactly what Firestore's create() reported.
  if (code === "23505") throw new FirestoreError(409, msg);
  // 23503 foreign_key_violation, 23502 not_null, 22xxx data errors -> a bad request, not an outage.
  if (/^(23|22)/.test(code)) throw new FirestoreError(400, msg);
  throw new FirestoreError(res.status, msg);
}
