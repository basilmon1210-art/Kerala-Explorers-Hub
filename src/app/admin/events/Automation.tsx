import { GlassCard, actionBtn, inputClass, primaryBtn } from "@/components/admin/ui";
import { overview } from "@/lib/discovery/run";
import { dateIST, dayMs } from "@/lib/discovery/calendar";
import { configureEvents, runEvents } from "../event-actions";

const label = (value?: string) =>
  value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "No run recorded";
export default async function Automation({ result }: { result?: string }) {
  const { config, report, storage, search } = await overview();
  const now = Date.now(),
    next = Date.parse(dateIST(now) + "T06:00:00+05:30");
  return (
    <GlassCard className="mb-5">
      <details open={!!result}>
        <summary className="cursor-pointer text-sm font-semibold">
          Daily discovery · {config.enabled ? "Enabled" : "Cleanup only"} · 6 AM IST
        </summary>
        <div className="mt-4 space-y-3 text-sm text-white/80">
          <p>
            Last successful discovery · {label(report?.lastSuccess)} IST
            <br />
            Next scheduled run · {label(new Date(next + (next <= now ? dayMs : 0)).toISOString())} IST
          </p>
          {result && (
            <p role="status" className="text-amber-200">
              {result}
            </p>
          )}
          {report?.stats && (
            <p>
              Last run ·{" "}
              {Object.entries(report.stats)
                .map(([key, count]) => count + " " + key)
                .join(" · ")}
            </p>
          )}
          {!!report?.failed?.length && (
            <details>
              <summary>Issues ({report.failed.length})</summary>
              <ul>
                {report.failed.map((s, i) => (
                  <li className="break-all" key={i}>
                    {s}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <form action={runEvents} className="flex gap-2">
            <button name="mode" value="preview" className={actionBtn}>
              Preview without saving
            </button>
            <button name="mode" value="apply" className={actionBtn}>
              Run now
            </button>
          </form>
          <form action={configureEvents} className="grid gap-3">
            <label>
              <input type="checkbox" name="enabled" defaultChecked={config.enabled} /> Discover events automatically
            </label>
            <label>
              Approved public calendars · one HTTPS URL per line
              <textarea
                className={inputClass + " mt-1 w-full"}
                rows={5}
                name="sources"
                defaultValue={config.sources.join("\n")}
                required
              />
            </label>
            <div className="flex flex-wrap gap-4">
              <label>
                Days ahead{" "}
                <input
                  className={inputClass}
                  name="days"
                  type="number"
                  required
                  min={1}
                  max={90}
                  defaultValue={config.days}
                />
              </label>
              <label>
                Images per day{" "}
                <input
                  className={inputClass}
                  name="images"
                  type="number"
                  required
                  min={0}
                  max={2}
                  defaultValue={config.images}
                />
              </label>
            </div>
            {!storage && <p>Cards match real photos by event, artist, venue or subject. Downloading new organizer photos requires private R2 and Images.</p>}
            <label>
              <input type="checkbox" name="searches" defaultChecked={!!config.searches} /> Supplement calendars with one
              daily Brave search {search ? "" : "(API key missing)"}
            </label>
            <p>
              Save changes before running. Preview skips paid searches and downloads. Up to 20 new listings per day and 100
              active listings. Editing or changing a status takes over management. Deleting an imported event blocks
              rediscovery.
            </p>
            <button className={primaryBtn + " justify-self-start"}>Save settings</button>
          </form>
        </div>
      </details>
    </GlassCard>
  );
}
