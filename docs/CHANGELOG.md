# Hybrid release changelog

## Final hardening changes

- The seed CLI defaults to a read-only inventory and guards all creates and replacements with preconditions.
- A private Cloudflare Cron Worker runs provider cleanup with a Firestore versioned lease, backoff and durable stages. Staff role changes use conditional writes. Archived chat cleanup targets only the confirmed departing sender. Drive originals stay with their owner.
- Incremental SQL 003 requires per-sender UUIDs, serializes thread updates and prevents repeated unread increments. The browser reuses compressed bytes and the submission ID while the same draft is pending. The storage trigger blocks references to missing and retired images. A read-only GitHub upload review script is included.
- Reconnects use ascending timestamp and ID pages after the last database checkpoint. Realtime inserts merge by ID. The browser rechecks UID, releases sockets and bounds network waits. Outstanding drafts are in memory and do not persist across tab closure.
- Public Firestore data now uses a service-mediated field allowlist and a new cache key namespace. Private data stays out of public caches. Role access, direct profile reads and archive access are tested locally.
- Admin article navigation and unfiltered user navigation use bidirectional cursors. Comment load-more uses a compound cursor. Legacy numbered requests can still use offsets. Moderation without text search is capped at 50. Story taxonomy filters run before the result limit. Admin dashboard counts use aggregations. Mixed-age stories still use projected in-memory sorting for date fallbacks and records lacking rank. Substring searches and role-filtered account lists still scan matching data. These paths need measurement before scaling.
- Featured Stories now has keyboard-accessible move buttons and numerical positions. A conditional revision write serializes concurrent edits. A conflict requires refreshing and trying again. Successful saves normalize duplicate ranks and invalidate the homepage. The atomic editor refuses sets of 498 or more to stay inside a single batch.
- The community gallery reserves provisional image space and the event carousel reuses its scroll offset per animation frame. No new animation packages or visual redesign.

## Previous hybrid baseline

## Database audit

The previous registry routed all 26 collections below to Supabase when its public keys were present. This describes source code behavior. The archive cannot establish whether any branch ran in production.

| Area | Firestore collections restored |
|---|---|
| Catalogue | districts, categories, subcategories, destinations, destinationGallery, hotels, restaurants |
| Accounts and awards | users, userProfiles, roles, badges, userBadges |
| Community | articles, comments, comment_likes, reports, destinationPhotos, driveConnections, notifications, suggestions, businesses |
| Operations | admin_requests, moderation, audit_logs, platformSettings, events |

- Removed collection routing, rollback environment lists, catalogue SQL, generated schema, non-chat PostgREST adapters, full import and Supabase seeding commands, keepalive workflow and stale deployment guides. Converted historical catalogue seed SQL to the same Firestore JSON fixture. Dry-run totals are 14 districts, 10 categories, 50 subcategories and 107 destinations.
- Retained Next.js, OpenNext, Cloudflare service, Firebase project, palette, typography, navigation and layouts. Kept administrator forms at /admin/categories, /admin/subcategories and /admin/destinations/new, folder navigation, server role checks, GitHub content uploads, badges and the 16:9 event carousel. No inline editing endpoint. Set a positive position at /admin/articles and save order. Lower numbers appear first. Unranked stories follow, with publication date and ID breaking ties. Only published, featured articles qualify.
- Chat now has pair uniqueness independent of ID, transactional delivery, last-message-aware receipts, unread counts, typing expiry and per-account WebSocket teardown. Firestore supplies public display cards and verification ticks in batches. No Supabase profile sync. The private bucket stores compressed new images. History uses timestamp and ID pagination. The profile page now offers confirmed deletion to the account owner.
- New story and profile images use Google Drive with link access. Destination submissions keep the existing moderation workflow. Public site artwork goes to GitHub. Old URLs remain readable when their owners continue serving them. No image files were copied. Existing Supabase public URLs are retained only for rendering historical links.
- Added Firestore rules, query indexes, client-side cooldowns via typing throttling, per-isolate API limits, request coalescing across identical public reads, cache versioning and awaited shared invalidation for relevant writes. Restored story comment count refresh on post, moderation and removal. The optional legacy Firebase Functions source was removed after compilation. No scheduled or billing-dependent Firebase deployment is required.
- Removed unused Firebase client storage and the full Firebase umbrella dependency. Kept modular Auth and App packages. Bundled variable Bricolage Grotesque and Inter locally, removed blur on sticky surfaces, cleared reveal timers, respected reduced motion and retained lazy media. No animation library was added.
- Replaced obsolete full-schema tests with real PostgreSQL via PGlite, role and RLS checks, chat-only migration fixtures, an end-to-end chat REST bridge and emulator checks. Hardened the local Worker harness to avoid overwriting an existing .dev.vars.
