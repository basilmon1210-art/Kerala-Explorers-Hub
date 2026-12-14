"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "@firebase/app";
import { getAuth, type Auth } from "@firebase/auth";
import { firebasePublicConfig, isFirebaseConfigured } from "./config";

/**
 * Browser Firebase SDK (Auth only). Public config only; access control is
 * enforced by Storage Security Rules and by server-side checks.
 *
 * Deliberately does NOT import `firebase/firestore`: all Firestore access goes through the
 * server, and that SDK pulls in protobufjs, which uses `new Function` and breaks
 * server rendering on Cloudflare Workers.
 */
let app: FirebaseApp | null = null;

function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured) throw new Error("Firebase is not configured");
  app ??= getApps().length ? getApp() : initializeApp(firebasePublicConfig);
  return app;
}

export const getClientAuth = (): Auth => getAuth(getFirebaseApp());
