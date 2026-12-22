# Daily Kerala events

The main Cloudflare Worker runs at 00:30 UTC every day, 6 AM in India. The OpenNext fetch handler and named exports remain available. The separate account deletion Worker in maintenance/ keeps its own five-minute schedule and service binding. Do not replace that Worker with the main Worker.

## Release

1. Keep the Firebase, public Next.js build variables, site URL and Worker secrets from [the deployment guide](DEPLOYMENT.md). The existing runtime Firebase service identity needs Firestore reads and writes. A build needs no Firebase service account. No rules, composite indexes, database migrations or seeds are needed. Keep messaging disabled during this rollout.
2. Use Node 24. Run `npm ci`, `npm run typecheck`, `npm test`, `npm run cf:build`, then `npx wrangler deploy --dry-run --outdir .open-next/check`. Verify the built bundle with the two commands below. Both intercept outbound traffic and work on fixtures. The chat setting in the second command only exists inside Miniflare.
3. Deploy the main Worker through the existing production integration or an authenticated `npm run cf:deploy`. Keep the wrapper `worker.js` as Wrangler's entry point. Check that the Worker lists `30 0 * * *`. It can take several minutes to propagate. A dashboard-only trigger on this same Worker must be preserved in Wrangler before deploying. The account deletion schedule belongs to its separate Worker.
4. For Cloudflare Builds use `npm run cf:verify -- "$(git rev-parse HEAD)"` to compare the edge response with the build SHA. For a local build without WORKERS_CI_COMMIT_SHA use `npm run cf:verify` to check the feature marker. An earlier release returning HTTP 200 fails this check. Also check Worker logs and the last run in /admin/events after the first scheduled execution. HTTP response headers alone cannot establish that the cron has fired.

```sh
node --no-warnings --experimental-strip-types tests/worker-rendering.mjs
node --no-warnings --experimental-strip-types tests/worker-rendering.mjs --kv --images --chat-fixture
```

## Operator controls

Use **Admin → Events → Daily discovery**. Save settings first. Preview reads the approved public calendars and computes a plan without writing to Firestore, acquiring images or calling the search provider. Run now shares the daily limits. Turning discovery off keeps expiry and pending cleanup running. Only a verified administrator can use these actions. Ordinary HTTP callers cannot invoke the scheduled route.

The defaults cover 90 days, including ongoing events, with 100 active listings and 20 new records per IST day. A new unconfirmed listing stays in drafts. Review covers missing venue or district, unavailable detail pages and conflicting dates. Invalid dates are discarded. The latest successful source check is recorded in the job report. An event's verification timestamp records its last saved verification so daily checks of unchanged records do not rewrite them.

Publishing, unpublishing, archiving or editing an imported record switches it to manual control, including its date and image. Delete and block prevents reimport by source identity or matching fingerprint. Existing manual records are never removed by automation. Finished events disappear from the carousel even between sweeps. Cancellation and postponement archive the matching automatic listing. A failed feed or a disappearing listing never causes an early deletion.

## Sources and costs

- The defaults include eight Kerala Tourism category calendars and the [Cochin Carnival committee programme](https://cochincarnival.org/). The importer reads public dated cards and their event-specific JSON-LD. For the committee it reads the published date range and structured programme data from the same-origin versioned asset. It selects one highlight each day alongside the festival itself. The marathon links to its organizer. It does not execute page scripts. It can also read explicitly dated RSS items and schema.org Event JSON from approved sources. A publisher layout change or missing date can reduce coverage. Districts come from the existing Firestore district catalogue. No dates or venues are guessed.
- A reviewed snapshot of the December 2026 programme covers the interval before the first successful committee import. It expires 72 hours after capture at the latest. The homepage only uses it when discovery and the source are enabled, Ernakulam is present and the first import is still pending. It never writes these entries to Firestore. Custom source lists remain under admin control. Include https://cochincarnival.org/ in a custom list to enable the programme.
- For other official publishers set EVENT_SOURCE_HOSTS to comma-separated exact hostnames in Worker configuration. Only approve public hosts whose policies allow this use. Add their HTTPS feed or calendar URLs under Events. Never use credential-bearing URLs. Search and image hosts never receive Firebase, chat or search credentials.
- Optional search uses BRAVE_SEARCH_KEY as a Worker secret. Enable the search checkbox to permit one daily Brave Search API request. Only approved result hosts are fetched and results must independently pass the same structured-data checks. Leave this off to avoid provider costs.
- A run bounds source requests at 16 including robots files, calendar reads and up to four detail checks with the committee enabled (five without it). The nearest two dates are checked first. Remaining slots rotate. At most 150 candidates enter reconciliation. Conditional requests reuse cached structured rows. Timeouts, backoff, robots restrictions and rate limits can defer some pages. The run records failures and the next detail cursor.
- The admin job reads bounded inventories once per run. It stops safely over 300 event records, 300 managed image records or 500 blocks to avoid deleting anything based on partial information. Review those limits before growth. Public reads use the existing published-field projection and optional KEH_CACHE. No homepage request initiates discovery.

## Event covers

The homepage sorts ongoing events first, then upcoming dates in chronological order. Featured status and admin ordering break ties within a date. Up to 16 events are shown. Cards prioritize an uploaded cover or licensed photo saved by the scheduled importer. Missing or broken images fall back to a real photograph from the reviewed library in public/event-photos. The title, artist, venue and subject matching rules also apply to future listings. When no match exists, or a fallback fails, the card keeps the date and details without a broken image. No AI image generator is used.

Each related photograph is captioned with its actual subject, source, photographer and license. An earlier concert, a different race or a venue photograph provides context and does not document the upcoming event. See src/lib/event-photos.json for file titles, source pages, authors, licenses and display positions. These are Wikimedia-hosted JPEG renditions served locally without pixel edits. The display crops to the card using CSS. Each photo retains its own license, including ShareAlike terms where applicable. Public library files are independent of event-specific photo cleanup.

The Google Images link opens a search for the event and location only when clicked. There is no automated scraping, referrer sharing or republishing of Google thumbnails. Check the original publisher, photographer and reuse terms before adding another photo. For a shared fallback, add the JPEG and attribution, then update src/lib/event-photo.ts and its tests. The daily importer can still use qualifying organizer photos with private storage enabled.

### Optional managed photos

The existing IMAGES binding resizes and encodes. Storage requires a private R2 binding called EVENT_IMAGES. No bucket is provisioned by this code. Check the account allowance and pricing before enabling storage. Keep public bucket access off. Add the following top-level property to wrangler.jsonc using the actual approved bucket name.

```json
"r2_buckets": [{ "binding": "EVENT_IMAGES", "bucket_name": "your-existing-private-bucket" }]
```

The job accepts only explicitly credited CC BY 4.0 and CC0 1.0 images, with corresponding creativecommons.org license URLs. Source hosts are approved by default for image fetches. EVENT_IMAGE_HOSTS can add exact image hosts. Optional EVENT_CATEGORY_IMAGES accepts a JSON object keyed by existing event category. Each value must be an approved image object with url, creditText and license. The category image is a fallback after the event and organizer images. Without confirmed rights, bindings or a valid download the site checks the reviewed photo library. No external source image is deleted.

Each file is at most 4 MiB before conversion and must pass type, signature, decoded dimensions and pixel limits. Images are padded to 1200 × 675 WebP. Up to two images are attempted per IST day. Serve only the generated names in managed-events/v1/ through the public image route. Keep the bucket bound until all pending cleanup has finished. Never reuse these private-bucket object keys for other features.

## Recovery and data ownership

Firestore stores the job lease, daily counters, calendar cache, settings and latest report in eventAutomation. The existing events collection holds cards. eventMedia records the owner and source before writing an object. eventBlocks stores the identities of deleted imports. All use the existing server access path. Firestore version checks protect admin edits and concurrent jobs. Interrupted runs release their lock after ten minutes. A single job can safely retry an interrupted upload. Pending expiry first archives auto-managed cards, then releases up to three owned objects, then deletes confirmed pending documents. Shared references and failed deletions retain the journal. Cache invalidation follows event changes. The external URL, attribution and license are public only when used by a published card. Supabase is never used for events.

## Messaging release gate

Follow [the independent chat checklist](CHAT-MIGRATION.md) with controlled A/B/C staging identities. Do not migrate or seed data to run this check. The read-only command `npm run chat:verify-release` needs a pre-existing A/B thread with a private attachment and active leases on a protected staging Worker. Provide these through a protected local process environment. Never commit tokens, cookies or environment files.

- NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for the intended Supabase project
- KEH_TEST_WORKER for the private HTTPS staging origin, KEH_TEST_CONVERSATION and KEH_TEST_IMAGE_MESSAGE
- KEH_TEST_MEMBER, KEH_TEST_PEER and KEH_TEST_OUTSIDER for the three fresh Firebase ID tokens
- KEH_TEST_MEMBER_SESSION, KEH_TEST_PEER_SESSION and KEH_TEST_OUTSIDER_SESSION for the matching raw session cookie values

The command checks distinct active identities, membership and message access, private signed image retrieval and anonymous denial. Also independently verify Realtime, history parity, revocation and signed URL expiry as described in the checklist. Only after all checks pass, set KEH_CHAT_ENABLED to the string true on the main Worker and deploy. Keep it false for rollback. The verifier never changes the production switch.
