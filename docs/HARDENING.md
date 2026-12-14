# Hybrid release hardening · 14 December 2026

This guide supersedes the previous hybrid release instructions where configuration changed. Keep Firebase Auth, Firestore and all IDs. The only SQL changes are in the dedicated messaging project. Nothing was deployed, seeded or imported remotely.

## Release order

1. Back up the current rules, index definitions, database and previous Worker revision. Pause messaging writes before switching RPCs. Review deletion jobs, especially jobs created while chat was disabled. If a job lacks a chat URL but the UID has messages, reconcile it before enabling automatic processing. Keep provider configuration stable until the queue is empty.
2. Follow DEPLOYMENT.md for Firebase credentials, OAuth, GitHub, third-party Firebase auth and Worker bindings. A working service account is now required for the projected catalogue. Deploy the merged indexes first. Wait for Ready.
3. On a project already using migrations 001 and 002, run only `supabase/migrations/202612140003_delivery.sql` in the SQL Editor as the project owner. For a fresh chat project apply all three files in order. The migration is transactional and should run once. Confirm the SQL owner can read storage.objects, verify the chat-images bucket is private and prohibit additional policies granting client writes. Keep the retired path table off Realtime. Do not reimport an existing target. For a first import use CHAT-MIGRATION.md before enabling new sends.
4. Deploy the application with messaging disabled until the new schema and access checks pass. Use a staging copy to test two Firebase participants, an unrelated account and a banned account. Send an image twice with the same submission UUID, confirm a single object and one unread message, then retry after a receipt. Verify that a signed URL expires, a disconnected client catches up across several pages and switching accounts clears the previous thread. Do not use real users for deletion tests.
5. Review the rule checklist below. Deploy only a merged and tested ruleset. Enable messaging and the maintenance Worker after the above checks. Older tabs must reload because a UUID is mandatory. On rollback stop the cron and disable sends. The earlier six-argument delivery function has lost its service grant. Do not enable an old sender or undo the schema over live messages.

## Automatic deletion and private storage

The private Worker uses a service binding named KEH. For staging change its service to the exact staging application Worker name and use separate secrets and provider projects. Generate a high-entropy secret locally, for example with `openssl rand -hex 32`. Enter the same value at both Wrangler prompts. Coordinate rotation with the existing Drive reconciliation caller.

```sh
npx wrangler secret put CRON_SECRET
npx wrangler deploy --dry-run -c maintenance/wrangler.jsonc
npx wrangler deploy -c maintenance/wrangler.jsonc
npx wrangler secret put CRON_SECRET -c maintenance/wrangler.jsonc
```

Deploy the application first. In Workers & Pages open kerala-explorers-hub-maintenance. Check Settings → Bindings for KEH, Variables and Secrets for CRON_SECRET, and Triggers or Cron Triggers for one schedule every five minutes UTC. The schedule is in Wrangler configuration. Do not add a second dashboard schedule. No public route, external scheduler, Queue or paid database is needed. Monitor invocation failures, pending job age, attempts and leases. Disable by removing the cron from configuration and redeploying. The scheduler fails closed until the secret is present.

Each hour eleven ticks process at most one job each. Minute 55 handles at most one unreferenced private image older than 48 hours when chat is enabled. A Firestore scan cursor rotates through pending jobs in pages of 12. A five-minute lease uses an update-time precondition. Failed runs back off from five minutes to one day. A crashed process leaves a recoverable lease. Stage checkpoints and remaining provider records determine the next batch. In maintenance mode the limits are one attachment or thread, 100 SQL messages, one Drive photo, three collection queries with up to 25 rows each, one like or 25 archived messages. A small interactive deletion can complete in one call. Larger jobs return 202. Protect roles during processing and never reuse a deleted UID.

Stage 0 permanently denies chat access, detaches private paths before Storage deletion, and prunes only the departing sender. An interrupted object deletion leaves a fenced orphan for a later sweep. SQL locks and a trigger prevent a committed reference to a fenced or missing object. The sweep reads storage metadata and uses the Storage API for removal. It does not modify storage tables directly. Failed sweeps become eligible again after an hour. The path ledger is private and retained. Unrecognized legacy names require manual review. Do not upload arbitrary files into this bucket.

The frozen archive is processed only after confirmed account deletion. The job removes matching sender documents and membership metadata from the legacy participants array, retains other senders and marks the parent archived_redacted. Never bulk reimport that archive after cutover. Review alternate data shapes, existing backups and quoted content separately. Drive originals are retained. Revocation or permanent loss of access may require the owner to review old sharing permissions.

## Seeding

The local parser never contacts Firebase. A plan reads the target with batchGet and prints each decision. No scheduled task runs this tool.

```sh
npm run seed:dry-run
npm run seed -- --plan
npm run seed -- --plan --replace
FIRESTORE_EMULATOR_HOST=127.0.0.1:8181 FIREBASE_PROJECT_ID=demo-keh KEH_CONFIRM_SEED=demo-keh npm run seed -- --apply
```

Load credentials in the local shell for a remote plan. A write requires --apply and KEH_CONFIRM_SEED equal to the exact project ID. Every remote write additionally requires KEH_ALLOW_REMOTE_SEED equal to CREATE- followed by that ID. Replacement also requires --replace and KEH_REPLACE_SEED equal to REPLACE- followed by the ID. Replacement overwrites matching documents including custom fields. Generated timestamps may change each plan. Use it only with a separately approved snapshot and backup. Unset these variables afterward. Commits require absence for creates and the observed update time for replacements. Re-plan after any failure. Never seed a populated production catalogue as part of deployment.

## Firestore checklist

- Export the deployed rules and indexes. Diff every match, nested path, wildcard, collection group and external app dependency. Firestore allows a request when any applicable allow rule succeeds. Remove conflicting broad grants only after tracing the clients that depend on them.
- The application now obtains public data via server projections in src/lib/firebase/public-fields.ts. Public lists and full documents are denied to direct clients. Only minimal status-only or empty fixture records pass the supplied direct get exceptions. Audit public URLs, formatted content and nested fields for embedded private information. Never place credentials in display fields.
- Confirm published gates for articles, destinations and events, approved businesses/photos/gallery and active categories. Check display-only taxonomy and profile fields. Exclude private email, addresses of users, phones, tokens, role grants, moderator notes, job state and archived chats. Test anonymous requests and ordinary, suspended, staff and owner identities in staging. Verify separate projects or clients using direct SDK reads before rollout.
- Check all writes go through authenticated Worker actions. The server bypasses rules. Restrict its credentials, verify signed sessions, compare JWT project IDs, and check live role data. Run the emulator tests and test actual indexes in staging. Merge indexes without deleting unrelated live definitions. Keep rollback copies. No blanket production deployment is part of this package.

## GitHub upload review

The administrator upload endpoint can create an unused random filename if the editor abandons a form or a response is lost. Export a secure JSON inventory of all image references including drafts, legacy URLs, settings and code references. From the project directory run `node scripts/review-github-uploads.mjs /secure/refs.json /path/to/asset-checkout`. It expects all four public/uploads directories and reports generated files older than 30 days whose filenames are absent. Check branches, CDN aliases and external consumers manually. There is no automatic GitHub deletion.

## Monitoring and limits

Inspect Workers Observability for CPU time per invocation, subrequests, failures and cold starts on both Workers. Check p95 and p99 after enabling the cron. Measure actual KV hit rate and propagation with two isolates. The local dry run only validates bundling. Under sustained load monitor storage growth and backlog against one sweep per hour. SQL orphan selection can scan many referenced objects. Profile it with staging data before large imports. Pause and investigate persistent failures. The schedule bounds work per tick and cannot guarantee free-plan CPU on deployed infrastructure.

References: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [Supabase Storage schema](https://supabase.com/docs/guides/storage/schema/design).
