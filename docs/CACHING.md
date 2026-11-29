# Firestore read caching (free tier)

**Root cause of the 50 000-reads/day outage:** `src/lib/firebase/firestore.ts` in the uploaded archive was a
truncated fragment (no imports, no `publicDb`/`adminDb`). It has been rebuilt, and public reads are now cached.

Why the obvious options do not work here:
* Cloudflare **Cache API** (`caches.default`) is a no-op on `*.workers.dev` URLs (only works on custom domains).
* Next.js `unstable_cache` / ISR need a persistent OpenNext incremental cache. `open-next.config.ts` uses none
  (and R2/D1 are off the table), so those caches were not shared between requests.

## What is implemented (`src/lib/firebase/firestore.ts`)
| Layer | Scope | Notes |
|---|---|---|
| Memory | per Worker isolate | TTL: taxonomy 2 h, destinations 30 min, everything else 10 min |
| Workers KV (optional) | all isolates | used only when a KV binding named `KEH_CACHE` exists |

* Identical simultaneous reads are de-duplicated.
* Only successful **public** reads are cached. Errors / 429s / `null` results are never cached; there are **no retries**.
* Firestore failing → the last good copy (≤ 24 h) is served instead of an empty page; after a 429 public reads back off for 60 s.
* `adminDb` (service account) is never cached. Private data is never read through `publicDb`.
* Admin edits call `revalidateContent()` → `invalidateCollections()`: the editing isolate refreshes immediately; other
  isolates refresh after ≤ 60 s **with KV**, otherwise when their TTL expires (≤ 30 min for destinations).
* `increment` (view counters) deliberately does not invalidate caches.

## Optional but recommended: enable the shared KV layer (free, no card)
1. Cloudflare dashboard → Workers & Pages → KV → **Create namespace** (e.g. `keh-cache`).
2. Add to `wrangler.jsonc`:
   ```jsonc
   "kv_namespaces": [{ "binding": "KEH_CACHE", "id": "<namespace id from step 1>" }]
   ```
3. Commit and let Workers Builds redeploy. Free KV limits: 100 000 reads and 1 000 writes per day.
