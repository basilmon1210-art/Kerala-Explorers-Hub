import { SignJWT } from "jose/jwt/sign";
import { importPKCS8 } from "jose/key/import";
import { firebaseEnv } from "./runtime.ts";
import { firebasePublicConfig } from "./config.ts";

/**
 * Google OAuth2 access token for the Firebase service account.
 *
 * Implemented with Web Crypto (via `jose`) instead of firebase-admin because
 * firebase-admin / gRPC do not run on Cloudflare Workers. The same code runs
 * on Node, so local `next dev` and the Worker behave identically.
 */
const SCOPES = [
  "https://www.googleapis.com/auth/datastore",
  "https://www.googleapis.com/auth/identitytoolkit",
  "https://www.googleapis.com/auth/cloud-platform",
].join(" ");

// Private to this server module. Never use the Next data cache or KEH_CACHE
// for bearer tokens, signed assertions or credentials.
type AccessToken = { value: string; refreshAt: number };
type TokenState = {
  project: string;
  issuer: string;
  cached?: AccessToken;
  inflight?: Promise<AccessToken>;
};
let state: TokenState | undefined;

export function projectId(): string {
  return firebaseEnv().FIREBASE_PROJECT_ID || firebasePublicConfig.projectId;
}

async function mint(email: string, privateKey: string): Promise<AccessToken> {
  const pem = privateKey.replace(/\\n/g, "\n").trim();
  const key = await importPKCS8(pem, "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: SCOPES })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(email)
    .setSubject(email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const started = Date.now();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Service account token exchange failed (${res.status})`);
  const { access_token, expires_in } = await res.json();
  if (typeof access_token !== "string" || !access_token.trim() ||
      !Number.isFinite(expires_in) || expires_in <= 0 || started + expires_in * 1000 <= Date.now()) {
    throw new Error("Invalid service account token response");
  }

  // Refresh two minutes early, or after 90% of a shorter lifetime.
  const skew = Math.min(120, expires_in * 0.1);
  return { value: access_token, refreshAt: started + (expires_in - skew) * 1000 };
}

export async function getAccessToken(): Promise<string> {
  const env = firebaseEnv();
  const project = env.FIREBASE_PROJECT_ID || firebasePublicConfig.projectId;
  const issuer = env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = env.FIREBASE_PRIVATE_KEY;
  if (!issuer || !privateKey?.trim()) throw new Error("Firebase service account is not configured");

  // Keep a single bounded slot and never reuse a different principal's token.
  if (state?.project !== project || state.issuer !== issuer) state = { project, issuer };
  const entry = state;
  if (entry.cached && entry.cached.refreshAt > Date.now()) return entry.cached.value;
  entry.inflight ??= mint(issuer, privateKey).then((token) => {
    entry.cached = token;
    return token;
  }).finally(() => {
    entry.inflight = undefined;
  });
  return (await entry.inflight).value;
}
