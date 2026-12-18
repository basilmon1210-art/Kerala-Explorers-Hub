import { unstable_rethrow } from "next/navigation";
import {accountCurrent} from "./claims";
import { decodeJwt } from "jose/jwt/decode";
import { importX509 } from "jose/key/import";
import { jwtVerify } from "jose/jwt/verify";
import { getAccessToken, projectId } from "./token";
import { SESSION_MAX_AGE_S } from "./config";

/**
 * Firebase session cookies, implemented on Web Crypto so it runs on
 * Cloudflare Workers (firebase-admin does not).
 *
 * Flow: browser signs in with the Firebase client SDK -> POSTs the ID token to
 * /api/auth/session -> we exchange it for a long-lived, httpOnly session
 * cookie via the Identity Toolkit API -> every server request verifies that
 * cookie's signature against Google's public certificates.
 */

export interface SessionUser {
  uid: string;
  expiresAt: number;
  authTime: number;
  email?: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

const SESSION_CERTS_URL = "https://www.googleapis.com/identitytoolkit/v3/relyingparty/publicKeys";
// Local-emulator testing only: ignored unless FIRESTORE_EMULATOR_HOST is also set.
const certsUrl = () =>
  process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_SESSION_CERTS_URL
    ? process.env.FIREBASE_SESSION_CERTS_URL
    : SESSION_CERTS_URL;

let certCache: { certs: Record<string, string>; exp: number } | null = null;

async function getCerts(): Promise<Record<string, string>> {
  if (certCache && certCache.exp > Date.now()) return certCache.certs;
  const res = await fetch(certsUrl(), { cache: "no-store" });
  if (!res.ok) throw new Error("Could not load Firebase public certificates");
  const certs = (await res.json()) as Record<string, string>;
  certCache = { certs, exp: Date.now() + 60 * 60 * 1000 };
  return certs;
}

/** Exchanges a freshly issued ID token for a session cookie value. */
export async function createSessionCookie(idToken: string): Promise<string> {
  // The API verifies the ID token itself; we additionally require a recent
  // sign-in so a stolen old token cannot mint a 5-day session.
  const claims = decodeJwt(idToken);
  const authTime = typeof claims.auth_time === "number" ? claims.auth_time : 0;
  if (Date.now() / 1000 - authTime > 5 * 60) throw new Error("Recent sign-in required");

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${projectId()}:createSessionCookie`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await getAccessToken()}`,
      },
      body: JSON.stringify({ idToken, validDuration: String(SESSION_MAX_AGE_S) }),
      cache: "no-store",
    },
  );
  if (!res.ok) throw new Error("Firebase session exchange failed: "+res.status);
  const { sessionCookie } = (await res.json()) as { sessionCookie: string };
  return sessionCookie;
}

/** Verifies a session cookie. Returns null for any invalid / expired cookie. */
export async function verifySessionCookie(cookie: string | undefined | null): Promise<SessionUser | null> {
  if (!cookie) return null;
  try {
    const pid = projectId();
    const certs = await getCerts();
    const { payload } = await jwtVerify(
      cookie,
      async (header) => {
        const pem = header.kid ? certs[header.kid] : undefined;
        if (!pem) throw new Error("Unknown signing key");
        return importX509(pem, "RS256");
      },
      { issuer: `https://session.firebase.google.com/${pid}`, audience: pid, algorithms: ["RS256"] },
    );
    if (!payload.exp || !payload.sub || !await accountCurrent(payload.sub,Number(payload.auth_time??0))) return null;
    return {
      uid: payload.sub,
      expiresAt:payload.exp,
      authTime:Number(payload.auth_time ?? 0),
      email: payload.email as string | undefined,
      emailVerified: payload.email_verified === true,
      name: payload.name as string | undefined,
      picture: payload.picture as string | undefined,
    };
  } catch (err) {
    unstable_rethrow(err);
    // Expired/forged cookies are routine; log only the reason (never the token).
    console.warn("[AUTH] session cookie rejected:", err instanceof Error ? err.message : err);
    return null;
  }
}

