/**
 * Firebase configuration.
 *
 * PUBLIC (safe in the browser): NEXT_PUBLIC_FIREBASE_*
 * SECRET (server only, never NEXT_PUBLIC_): FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY
 */
export const firebasePublicConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

/** True when the public Firebase env vars are present. */
export const isFirebaseConfigured = Boolean(
  firebasePublicConfig.apiKey && firebasePublicConfig.projectId,
);

/** Server-only: service account is available (required for admin/auth writes). */
export function hasServiceAccount(): boolean {
  return Boolean(
    process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY,
  );
}

export const SESSION_COOKIE = "__keh_session";
/** Session cookie lifetime: 5 days. */
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 5;
