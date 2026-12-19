import { getCloudflareContext } from "@opennextjs/cloudflare";
import { runDiscovery } from "@/lib/discovery/run";

export const dynamic = "force-dynamic";
export async function POST() {
  const env = getCloudflareContext().env as { KEH_EVENT_TRIGGER?: { time: number } };
  if (!Number.isFinite(env.KEH_EVENT_TRIGGER?.time)) return new Response(null, { status: 403 });
  const result = await runDiscovery({ scheduled: true });
  console.info("Daily events", result.state, result.stats, "issues", result.failed.length);
  return new Response(null, { status: 204 });
}
