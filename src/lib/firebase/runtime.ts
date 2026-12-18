import { getCloudflareContext } from "@opennextjs/cloudflare";
import { unstable_rethrow } from "next/navigation.js";

type FirebaseEnv = {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  KEH_CACHE?: unknown;
};

/**
 * Server only. Read the current Worker's bindings inside a request. Plain Node
 * (next start, tests and CLI tools) has no OpenNext request context.
 * Never merge credentials from two environments or capture them at import time.
 */
export function firebaseEnv(): FirebaseEnv {
  if (typeof window !== "undefined") throw new Error("Firebase admin code must not run in the browser");
  try {
    return getCloudflareContext().env as FirebaseEnv;
  } catch (err) {
    unstable_rethrow(err);
    const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
    return { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY };
  }
}

export function hasServiceAccount(): boolean {
  const env = firebaseEnv();
  return Boolean(env.FIREBASE_CLIENT_EMAIL?.trim() && env.FIREBASE_PRIVATE_KEY?.trim());
}
