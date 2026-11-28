# Firebase architecture

| Concern | Implementation |
|---|---|
| Database | Firestore (`src/lib/firebase/firestore.ts`) |
| Auth | Firebase Authentication in the browser → httpOnly **session cookie** verified on the server (`src/lib/firebase/session.ts`) |
| Images | Firebase Storage (`src/services/imageService.ts`, `firebase/storage.rules`) |
| Backend logic | Cloud Functions (`functions/`) + Next.js server actions/routes |
| Privileged access | Service account used **server-side only** |

> **Why REST instead of `firebase-admin` inside Next.js?** The site runs on Cloudflare Workers, where
> `firebase-admin`/gRPC do not work. The Next.js server therefore talks to Firestore/Identity Toolkit over
> REST with a service-account token signed with Web Crypto (`token.ts`). `firebase-admin` is used in
> `functions/` (Node), where it is supported. The same code runs on plain Node for local dev.

## Collections

| Collection | Purpose | Public read? |
|---|---|---|
| `districts`, `subcategories` | taxonomy | yes |
| `categories` | taxonomy (`is_active`, `display_order`) | active only |
| `destinations` | places **and** food dishes — `content_type: "destination" \| "food"` | `status == published` |
| `destinationGallery` | extra photos per destination (`destination_id`) | `approved == true` |
| `hotels`, `restaurants` | listings with `latitude`, `longitude`, `geohash`, `approval_status` | `approved` only |
| `businesses` | user submissions awaiting review | owner/admin |
| `articles`, `comments`, `comment_likes`, `reports` | stories & community | published/active |
| `users` / `userProfiles` / `roles` | private account / public profile / authorisation | profiles only |
| `favourites`, `itineraries`, `reviews`, `notifications`, `suggestions`, `community_photos`, `admin_requests` | per-user content | owner/staff |
| `destinationPhotos` | community photo **metadata** (image stays in the contributor's Google Drive) | `approved` only |
| `driveConnections` | encrypted Google refresh tokens | **never** (server only) |
| `badges`, `userBadges` | badge catalogue and assignments (server-written) | active badges / assignments |
| `moderation`, `audit_logs`, `platformSettings` | staff logs / site settings (`platformSettings/main`) | settings only |

Relationships use stable ids (e.g. `destinations.district_id` = a `districts` doc id). Seeded records use their
**slug as id** (`districts/idukki`); records created in the dashboard get auto ids.

`itineraries`, `reviews`, `favourites` have Security Rules and types but **no UI yet** (not part of this task).

`comments` is the single comment collection for destinations *and* stories (a `destinationComments` collection would duplicate it).
`community_photos` was replaced by `destinationPhotos`.

## Authorisation model
* Identity = verified session cookie. **Role = `roles/{uid}`**, a document no client can write.
* `requireRole()` runs in every admin page and every server action; middleware is only a first gate.
* The header/comments read `/api/auth/me` for display only.
* `SUPER_ADMIN_EMAIL` bootstraps the first admin — honoured **only for a verified email**, then persisted to `roles/{uid}`
  so Firestore/Storage rules agree.
* Comments, likes and reports are written by the server (`/api/comments`), which enforces ownership,
  the 15-hour edit window, length limits and cascade deletes. Rules deny direct client writes.

## 5 km nearby search
1. `geohash` (precision 9) is computed from the coordinates **on every save** (admin action; Cloud Function re-checks).
2. `geohashRanges(center, 5 km)` → ≤ 9 range queries `approval_status == approved && geohash in [start,end]`.
3. `selectNearby()` de-duplicates, drops rows without valid coordinates, applies the exact great-circle distance
   cut-off, sorts nearest-first. District is never used.
4. `/api/nearby` is called only when the Hotels/Restaurants tab is first opened; results are paginated (10/page).
Requires the composite indexes in `firebase/firestore.indexes.json`.

## Caching
Public reads are tagged `fs:<collection>` in the Next.js data cache (5 min TTL). Every admin write calls
`revalidateContent()` → `revalidateTag` + `revalidatePath("/", "layout")`. Edits made outside the dashboard are
caught by the `revalidate*` Cloud Functions → `POST /api/revalidate`.
Destination/listing pages use one projected query (`select`) of card fields for all published destinations instead
of one query per page.

## Data migration
* **Seed content** (14 districts, 10 categories, 50 subcategories, 107 destinations) is parsed from the original SQL in
  `legacy/supabase-seed/`: `npm run seed:dry-run`, then `npm run seed` (needs the service-account env vars). Re-runnable.
* **Live data in your old Supabase project** (users, comments, stories, suggestions…) is **not** migrated automatically.
  The remote project is untouched. Export the tables you need and import them into the matching collections
  (renames: `destination_gallery→destinationGallery`, `saved_places→favourites`, `settings→platformSettings/main`,
  `comment_reports→reports`, `suggestion_reviews→moderation`; `profiles` splits into `users` + `userProfiles` + `roles`).
  Auth users: export from Supabase and use `firebase auth:import --hash-algo=BCRYPT`, keeping the same uid so
  document ids still line up.
