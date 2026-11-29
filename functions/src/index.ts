import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret, defineString } from "firebase-functions/params";
import * as functionsV1 from "firebase-functions/v1";
import { geohashForLocation } from "geofire-common";

/**
 * Cloud Functions (Admin SDK) for backend logic that should run next to the data,
 * independent of the web app:
 *   1. provisionUser   — create users / userProfiles / roles docs when someone signs up
 *   2. removeUserData  — clean up when an auth user is deleted
 *   3. syncGeohash     — keep `geohash` consistent with latitude/longitude on hotels/restaurants
 *   4. countComments   — maintain articles.comment_count
 *   5. revalidateSite  — purge the website cache when public content changes anywhere
 */
initializeApp();
const db = getFirestore();

const SITE_URL = defineString("SITE_URL"); // e.g. https://keralaexplorershub.com
const REVALIDATE_SECRET = defineSecret("REVALIDATE_SECRET");
const CRON_SECRET = defineSecret("CRON_SECRET");

// 1 ──────────────────────────────────────────────────────────────────────────
export const provisionUser = functionsV1.auth.user().onCreate(async (user) => {
  const now = new Date().toISOString();
  const roleRef = db.doc(`roles/${user.uid}`);
  // create() fails if it exists => idempotent with the web app's own provisioning.
  try {
    await roleRef.create({ role: "user", status: "active", is_super_admin: false, promoted_by: null, promoted_at: null, created_at: now });
  } catch {
    return;
  }
  await Promise.all([
    db.doc(`users/${user.uid}`).set({ email: user.email ?? null, phone: null, country: null, state: null, district: null, created_at: now, updated_at: now, last_login: null }, { merge: true }),
    db.doc(`userProfiles/${user.uid}`).set({ full_name: user.displayName ?? null, username: null, avatar_url: user.photoURL ?? null, bio: null, updated_at: now }, { merge: true }),
  ]);
});

// 2 ──────────────────────────────────────────────────────────────────────────
export const removeUserData = functionsV1.auth.user().onDelete(async (user) => {
  const batch = db.batch();
  for (const c of ["users", "userProfiles", "roles"]) batch.delete(db.doc(`${c}/${user.uid}`));
  const favourites = await db.collection("favourites").where("user_id", "==", user.uid).get();
  favourites.forEach((d) => batch.delete(d.ref));
  await batch.commit();
});

// 3 ──────────────────────────────────────────────────────────────────────────
async function syncGeohash(event: { data?: { after: FirebaseFirestore.DocumentSnapshot } }) {
  const after = event.data?.after;
  if (!after?.exists) return;
  const d = after.data()!;
  const lat = d.latitude, lng = d.longitude;
  const valid = typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  const expected = valid ? geohashForLocation([lat, lng], 9) : null;
  if ((d.geohash ?? null) !== expected) await after.ref.update({ geohash: expected });
}
export const syncHotelGeohash = onDocumentWritten("hotels/{id}", syncGeohash);
export const syncRestaurantGeohash = onDocumentWritten("restaurants/{id}", syncGeohash);

// 4 ──────────────────────────────────────────────────────────────────────────
export const countComments = onDocumentWritten("comments/{id}", async (event) => {
  const ids = new Set<string>();
  for (const snap of [event.data?.before, event.data?.after]) {
    const articleId = snap?.exists ? snap.data()?.article_id : null;
    if (articleId) ids.add(articleId);
  }
  await Promise.all(
    [...ids].map(async (articleId) => {
      const agg = await db.collection("comments").where("article_id", "==", articleId).where("status", "==", "active").count().get();
      const ref = db.doc(`articles/${articleId}`);
      if ((await ref.get()).exists) await ref.update({ comment_count: agg.data().count, updated_at: new Date().toISOString() });
    }),
  );
});

// 5 ──────────────────────────────────────────────────────────────────────────
async function purge(collection: string) {
  const res = await fetch(`${SITE_URL.value().replace(/\/$/, "")}/api/revalidate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-revalidate-secret": REVALIDATE_SECRET.value() },
    body: JSON.stringify({ collections: [collection] }),
  });
  if (!res.ok) throw new Error(`revalidate ${collection} failed: ${res.status}`);
}

export const revalidateDestinations = onDocumentWritten({ document: "destinations/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("destinations"));
export const revalidateCategories = onDocumentWritten({ document: "categories/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("categories"));
export const revalidateSubcategories = onDocumentWritten({ document: "subcategories/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("subcategories"));
export const revalidateDistricts = onDocumentWritten({ document: "districts/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("districts"));
export const revalidateGallery = onDocumentWritten({ document: "destinationGallery/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("destinationGallery"));
export const revalidateHotels = onDocumentWritten({ document: "hotels/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("hotels"));
export const revalidateRestaurants = onDocumentWritten({ document: "restaurants/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("restaurants"));
export const revalidateArticles = onDocumentWritten({ document: "articles/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("articles"));
export const revalidatePhotos = onDocumentWritten({ document: "destinationPhotos/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("destinationPhotos"));
export const revalidateBadges = onDocumentWritten({ document: "badges/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("badges"));
export const revalidateUserBadges = onDocumentWritten({ document: "userBadges/{id}", secrets: [REVALIDATE_SECRET] }, () => purge("userBadges"));

// 6 ──────────────────────────────────────────────────────────────────────────
// Google Drive: full reconciliation of every contributor's photos (deleted / trashed / revoked) and
// renewal of Drive push channels. This is the SAFETY NET behind push notifications, which Google
// does not guarantee to deliver. Runs hourly => worst case a deleted photo disappears within ~1 hour.
export const driveReconcile = onSchedule({ schedule: "every 60 minutes", secrets: [CRON_SECRET], timeoutSeconds: 540 }, async () => {
  const res = await fetch(`${SITE_URL.value().replace(/\/$/, "")}/api/drive/reconcile`, {
    method: "POST",
    headers: { "x-cron-secret": CRON_SECRET.value() },
  });
  if (!res.ok) throw new Error(`drive reconcile failed: ${res.status}`);
  console.log("drive reconcile", await res.text());
});
