# Test report · 14 December 2026

These results are from the supplied code after the hybrid changes. They do not represent a deployed site. The command outputs for individual checks are under evidence/. The Next and Worker suites share test cases, so their totals should not be added together.

| Check | Result | What it covers |
|---|---|---|
| npm run typecheck | Passed | TypeScript application and generated Next types |
| npm test | 82/82 | REST codec, catalogue relationships, carousel timers and cleanup, events, badge and role policies, Drive and GitHub helpers, navigation and geography |
| npm run test:integration | 4/4 | Real PostgreSQL in PGlite with simulated Supabase auth and storage schemas, three SQL migrations, role grants, expiration, unrelated participants, receipts, blocked users, deletion retry, importer CLI and mismatch detection |
| npm run test:rules | 75/75 | 62 Firestore Emulator read/write assertions, 6 seed and 3 lease/archive checks and 4 checks for Firestore routing with Supabase keys set, cache invalidation, compound comments and rejection of unrestricted article queries |
| Next.js production build | Passed | Next 15.5.29 built against local fixtures, local variable fonts and TypeScript validation |
| OpenNext production bundle | Passed | Cloudflare adapter and bundled middleware |
| Production server end-to-end | 234/234 | 225 application checks plus 9 Chromium checks |
| Worker end-to-end | 225/225 | Same 225 application checks in local workerd |
| Wrangler deployment dry run | Passed | 9,174.06 KiB upload, 1,781.62 KiB gzip for the fixture build. No deployment |
| Scheduled Worker dry run | Passed | 0.73 KiB upload, 0.45 KiB gzip, KEH service binding resolved in the manifest |

## Observations

Each complete Next suite passed with both image sizes. Values are elapsed milliseconds over eight scripted 200-pixel scroll steps with a requestAnimationFrame after each step. The browser used two local JPEG fixtures (desktop wallpaper and a Matplotlib sample photograph). Each request received the same file in its run. The homepage loaded 23 images and the destination page 5. Resource counts in evidence include cache and local requests. The METRICS tuples list elapsed milliseconds, loaded images and resource entries.

| Viewport | Page | 2880×1800 first | 2880×1800 repeat | 512×600 |
|---|---|---:|---:|---:|
| 390×844 | Home | 538 | 274 | 275 |
| 390×844 | Munnar | 1625 | 1323 | 105 |
| 820×1180 | Home | 556 | 287 | 184 |
| 820×1180 | Munnar | 250 | 376 | 109 |
| 1440×900 | Home | 314 | 118 | 117 |
| 1440×900 | Munnar | 118 | 109 | 105 |

Large-image decoding and painting are plausible contributors, especially on the phone-width Munnar page. The harness bypassed normal image resizing to stress the browser. Shared CPU, different file content and software rendering limit comparisons. These times are neither real-device FPS nor before-and-after measurements. Check the deployed image optimizer, actual response dimensions, layout shifts, long tasks, sticky header and React commits in a physical-device trace before declaring the stutter resolved. The event carousel already throttles with animation frames and disconnects listeners. The sticky header uses an opaque background.

The cold nearby fixture took three Firestore queries and returned ten documents. Page two and a repeat of page one added zero queries and zero documents. This is a single local isolate. Production CPU, total outbound subrequests, cross-isolate invalidation and cron delivery were not measured. The scheduler tests exercise a fake service binding and actual local Worker routes. Concurrency tests include simultaneous HTTP retries, a real Firestore emulator write race and PGlite, which serializes SQL on one connection. Multi-session PostgreSQL contention and hosted storage races still require staging.

An initial attachment fixture attempted to insert storage metadata as service_role and was correctly denied. The fixture now creates metadata as the database owner before switching to service_role. The production permissions were not broadened. The build emitted expected static rendering diagnostics on no-store routes and an OpenNext compatibility date advisory. No fresh remote dependency audit was performed. Dependencies and lockfile match the hybrid baseline.

## How to reproduce

Use Node 24, Java 21 for the Firestore emulator and a clean checkout. Run npm ci and the commands above. For rules tests start the Firebase CLI Firestore emulator with the supplied rules and project demo-keh, setting the local Firestore port to 8181 in a temporary emulator configuration. Alternatively use the standalone Cloud Firestore emulator jar, as tested here.

```sh
java -jar "$FIRESTORE_EMULATOR_JAR" --host 127.0.0.1 --port 8181 --project_id demo-keh --rules firebase/firestore.rules
# In a second terminal
npm run test:rules
npm run test:e2e
E2E_TARGET=workers npm run test:e2e
npx wrangler deploy --dry-run
```

Test fixtures require free localhost ports 3055 and 8097–8099. Run Worker tests without .dev.vars or live environment files. The harness creates temporary test values and deletes its .dev.vars on normal exit. Check for leftover fixtures after an interruption. The Worker test builds the Next production application and OpenNext worker. The local Next test reused that same Next build with E2E_SKIP_BUILD=1. Build again with real environment values before release.

For optional Chromium checks install playwright-core 1.66.0 separately with npm install --no-save --package-lock=false playwright-core@1.66.0. Set KEH_IMAGE_FIXTURE to a local JPEG path. Set CHROMIUM_PATH to an installed Chromium binary and KEH_BROWSER_TEST=1 for the Next server test. The local installation lacked its system Chromium executable, so the run used a portable headless Chromium. The sandbox denied network-interface enumeration. The test runner bound to loopback and used a test-only Node loopback fallback for Wrangler. It is not part of the Worker or release source.


## Live tests still required

The application tests use signed fixture session cookies, a local Identity Toolkit and Firestore stand-in, mocked Google Drive, GitHub helper tests and a narrow REST bridge into PostgreSQL. Browser checks covered heading presence, scroll movement, no horizontal overflow and no page exceptions on the homepage and Munnar destination at 390×844, 820×1180 and 1440×900. The browser substituted local JPEG fixtures for image requests and blocked other external resources. These checks cannot demonstrate real-device frame rate, image decoding performance or visual equivalence.

No real service-account key, Firebase users, Supabase project credentials, Drive consent, GitHub write token or Cloudflare account was used. The hosted JWT exchange, production RLS and query indexes, WebSocket delivery and reconnection, actual object signatures and expiry, full account cleanup during provider outages, Drive sharing and deletion, public GitHub image delivery, cross-isolate KV invalidation, production quotas and deployed scrolling remain unverified. Complete the runbook before enabling chat.
