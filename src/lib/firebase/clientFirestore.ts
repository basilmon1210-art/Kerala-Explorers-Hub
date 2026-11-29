"use client";

import { getApp } from "firebase/app";
import { getClientAuth } from "./client";

/**
 * Browser-only Firestore SDK, loaded lazily so it is never evaluated during server rendering
 * (it pulls in protobufjs, which breaks on Cloudflare Workers). Used ONLY for real-time chat
 * listeners; every chat WRITE goes through /api/chat. Access is enforced by Security Rules.
 */
export async function loadClientFirestore() {
  getClientAuth(); // makes sure the Firebase app is initialised
  const fs = await import("firebase/firestore");
  return { fs, db: fs.getFirestore(getApp()) };
}
