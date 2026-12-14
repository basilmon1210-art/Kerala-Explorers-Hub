import { SignJWT, jwtVerify } from "jose";

/** The ONLY scope requested: per-file access to files this app creates in the user's Drive. */
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const FLOW_COOKIE = "__keh_drive_oauth";
const FLOW_TTL_S = 10 * 60;

const b64url = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** RFC 7636 PKCE pair. */
export async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  return { verifier, challenge };
}

export const randomState = () => b64url(crypto.getRandomValues(new Uint8Array(24)));

export function buildAuthUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string; loginHint?: string; base?: string }): string {
  const q = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    response_type: "code",
    scope: DRIVE_SCOPE,
    access_type: "offline", // refresh token
    prompt: "consent", // always return a refresh token
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: "S256",
    include_granted_scopes: "false",
  });
  if (p.loginHint) q.set("login_hint", p.loginHint);
  return `${p.base ?? "https://accounts.google.com/o/oauth2/v2/auth"}?${q}`;
}

// ---- signed, short-lived flow cookie: binds state + PKCE verifier + user + return path to THIS browser ----
export interface FlowState { state: string; verifier: string; uid: string; next: string }

const secret = (keyB64: string | undefined) => {
  if (!keyB64) throw new Error("DRIVE_TOKEN_ENCRYPTION_KEY is not configured");
  return new TextEncoder().encode(`drive-oauth-flow:${keyB64}`);
};

export async function signFlow(f: FlowState, keyB64 = process.env.DRIVE_TOKEN_ENCRYPTION_KEY): Promise<string> {
  return new SignJWT({ ...f })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${FLOW_TTL_S}s`)
    .sign(secret(keyB64));
}

export async function verifyFlow(token: string | undefined, keyB64 = process.env.DRIVE_TOKEN_ENCRYPTION_KEY): Promise<FlowState | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(keyB64), { algorithms: ["HS256"] });
    const { state, verifier, uid, next } = payload as unknown as FlowState;
    return state && verifier && uid && next ? { state, verifier, uid, next } : null;
  } catch {
    return null;
  }
}

export const FLOW_COOKIE_MAX_AGE = FLOW_TTL_S;

/** Return paths are limited to known in-site pages (no open redirects): destination pages (+ optional #hash), /messages, a profile and the story writer (never /admin). */
export function safeReturnPath(next: string | null | undefined): string {
  const fallback = "/";
  if (!next) return fallback;
  const ok =
    /^\/destinations\/[a-z0-9-]{1,120}(#(photos|overview|hotels|restaurants))?$/.test(next) ||
    /^\/(messages|stories\/write)$/.test(next) ||
    /^\/profile\/[A-Za-z0-9_-]{1,64}$/.test(next);
  return ok ? next : fallback;
}
