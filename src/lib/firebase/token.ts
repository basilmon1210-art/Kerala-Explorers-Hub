import {SignJWT} from "jose/jwt/sign";
import {importPKCS8} from "jose/key/import";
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

let cached: { token: string; exp: number } | null = null;
let inflight: Promise<string> | null = null;

/** Guard: secrets must never be reachable from browser bundles. */
function assertServer() {
  if (typeof window !== "undefined") throw new Error("Firebase admin code must not run in the browser");
}

export function projectId(): string {
  return process.env.FIREBASE_PROJECT_ID || firebasePublicConfig.projectId;
}

async function mint(): Promise<string> {
  assertServer();
  const email = process.env.FIREBASE_CLIENT_EMAIL;
  // Env stores often flatten newlines to a literal "\n".
  const pem = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!email || !pem) throw new Error("Firebase service account is not configured");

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

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Service account token exchange failed (${res.status})`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: json.access_token, exp: Date.now() + (json.expires_in - 120) * 1000 };
  return json.access_token;
}

export async function getAccessToken(): Promise<string> {
  if (cached && cached.exp > Date.now()) return cached.token;
  inflight ??= mint().finally(() => {
    inflight = null;
  });
  return inflight;
}
