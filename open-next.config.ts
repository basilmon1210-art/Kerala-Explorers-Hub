import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";

/**
 * Cache layout on Cloudflare:
 *  - R2  : stores pre-rendered pages + the Next.js data cache (public Firestore reads).
 *  - D1  : tag index, so `revalidateTag("fs:destinations")` from the admin dashboard
 *          invalidates every cached page/query built from that data.
 *  - DO  : queue that runs background ISR revalidation.
 *  - Regional cache (short-lived) in front of R2 for speed, kept short so admin edits
 *          reach every data centre within about a minute.
 */
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, { mode: "short-lived" }),
  tagCache: d1NextTagCache,
  queue: doQueue,
});
