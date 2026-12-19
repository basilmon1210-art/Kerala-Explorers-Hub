import Automation from "./Automation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import ImageUploader from "@/components/admin/ImageUploader";
import ConfirmButton from "@/components/admin/ConfirmButton";
import { Badge, ErrorBanner, Field, GlassCard, PageTitle, actionBtn, dangerBtn, inputClass, primaryBtn, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { deleteEventAction, saveEventAction, setEventStatusAction } from "../event-actions";
import { EVENT_CATEGORIES, PHASE_LABEL, compareForDisplay, dateLabel, eventPhase, timeLabel } from "@/lib/events";
import type { EventRow } from "@/types/entities";

export const dynamic = "force-dynamic";

const sel = "flex flex-col gap-1";
const lbl = "text-xs font-medium uppercase tracking-wide text-white/50";

function EventForm({ e, districts }: { e?: EventRow; districts: Array<{ id: string; name: string }> }) {
  return (
    <form action={saveEventAction} className="grid gap-3 md:grid-cols-2">
      {e && <input type="hidden" name="id" value={e.id} />}
      <div className="md:col-span-2"><Field label="Event title" name="title" defaultValue={e?.title} required /></div>
      <Field label="Slug" name="slug" defaultValue={e?.slug} placeholder="auto from title" />
      <label className={sel}>
        <span className={lbl}>Category</span>
        <select name="category" defaultValue={e?.category ?? ""} className={inputClass}>
          <option value="">—</option>
          {EVENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className={sel}>
        <span className={lbl}>District</span>
        <select name="district_id" defaultValue={e?.district_id ?? ""} className={inputClass}>
          <option value="">—</option>
          {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <Field label="Exact location" name="location" defaultValue={e?.location} placeholder="Venue, town" />
      <Field label="Start date (IST)" name="start_date" type="date" defaultValue={e?.start_date} required />
      <Field label="End date (optional)" name="end_date" type="date" defaultValue={e?.end_date} help="Leave empty for a one-day event" />
      <Field label="Start time (optional)" name="start_time" type="time" defaultValue={e?.start_time?.slice(0, 5)} help="Indian Standard Time" />
      <Field label="End time (optional)" name="end_time" type="time" defaultValue={e?.end_time?.slice(0, 5)} />
      <div className="md:col-span-2"><Field label="Short description" name="description" defaultValue={e?.description} textarea help="Up to 1000 characters" /></div>
      <ImageUploader name="cover_image" folder="events" label="Cover image (16:9 works best)" defaultValue={e?.cover_image} />
      <Field label="Booking / information link (https)" name="external_url" type="url" defaultValue={e?.external_url} placeholder="https://…" />
      <label className={sel}>
        <span className={lbl}>Status</span>
        <select name="status" defaultValue={e?.status ?? "draft"} className={inputClass}>
          <option value="draft">Draft (hidden)</option>
          <option value="published">Published</option>
          <option value="archived">Archived (hidden)</option>
        </select>
      </label>
      <Field label="Display order (lower first)" name="display_order" type="number" defaultValue={e?.display_order ?? 0} />
      <label className="flex items-center gap-2 text-sm text-white/80 md:col-span-2">
        <input type="checkbox" name="featured" defaultChecked={e?.featured} className="accent-spice" /> Featured (shown before other upcoming events)
      </label>
      <div className="md:col-span-2"><button type="submit" className={primaryBtn}>{e ? "Save event" : "Create event"}</button></div>
    </form>
  );
}

export default async function AdminEventsPage({ searchParams }: { searchParams: Promise<{ error?: string; status?: string; result?: string }> }) {
  await requireRole("admin");
  const { error, status, result } = await searchParams;
  const [events, districts] = await Promise.all([
    adminDb.list<EventRow>("events", status==="review" ? {where:[["verification","==","review"]]} : status && ["draft", "published", "archived"].includes(status) ? { where: [["status", "==", status]] } : {}),
    adminDb.list<{ name: string }>("districts", { select: ["name"] }),
  ]);
  districts.sort((a, b) => a.name.localeCompare(b.name));
  const dname = new Map(districts.map((d) => [d.id, d.name]));
  const nowD = new Date();
  events.sort((a, b) => compareForDisplay(a, b, nowD));

  return (
    <div>
      <PageTitle title="Events — What’s New in Kerala" subtitle="Published events that have not finished appear in the homepage carousel. Times are Indian Standard Time." />
      <ErrorBanner message={error} />
      <Automation result={result} />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {["", "published", "draft", "review", "archived"].map((s) => (
          <a key={s || "all"} href={s ? `/admin/events?status=${s}` : "/admin/events"} className={`rounded-full px-3 py-1.5 transition-colors ${(status ?? "") === s ? "bg-spice text-white" : "bg-white/10 text-white/70 hover:bg-white/20"}`}>{s || "All"}</a>
        ))}
      </div>

      <GlassCard className="mb-6">
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-white">＋ New event</summary>
          <div className="mt-4"><EventForm districts={districts} /></div>
        </details>
      </GlassCard>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead><tr><th className={thClass}>Event</th><th className={thClass}>When (IST)</th><th className={thClass}>Where</th><th className={thClass}>Status</th><th className={thClass}>Actions</th></tr></thead>
          <tbody>
            {events.length === 0 && <tr><td colSpan={5} className={`${tdClass} py-10 text-center text-white/40`}>{status ? "No matching events." : "No events yet. Use “＋ New event” or preview daily discovery."}</td></tr>}
            {events.map((e) => {
              const phase = eventPhase(e, nowD);
              return (
                <tr key={e.id} className="align-top hover:bg-white/5">
                  <td className={tdClass}>
                    <span className="font-medium text-white">{e.title}</span> {e.featured && <Badge tone="sand">Featured</Badge>}
                    <p className="text-xs text-white/40">{e.category ?? "—"}</p>
                    {e.management && <p className="text-xs">{e.management} · {e.verification} {e.cleanup==="pending" && "· cleanup pending"}</p>}
                    {e.source_url?.startsWith("https://") && <a href={e.source_url} rel="noopener noreferrer" target="_blank" className="text-xs underline">View source</a>}
                  </td>
                  <td className={tdClass}>{dateLabel(e)}<p className="text-xs text-white/40">{timeLabel(e) || "all day"}</p></td>
                  <td className={tdClass}>{[e.location, e.district_id && dname.get(e.district_id)].filter(Boolean).join(", ") || "—"}</td>
                  <td className={tdClass}>
                    <Badge tone={e.status === "published" ? "green" : e.status === "archived" ? "red" : "neutral"}>{e.status}</Badge>{" "}
                    {e.status === "published" && <Badge tone={phase === "happening_now" ? "orange" : phase === "completed" ? "neutral" : "sand"}>{PHASE_LABEL[phase]}</Badge>}
                  </td>
                  <td className={tdClass}>
                    {e.cleanup==="pending" ? <span>Cleanup pending</span> : <div className="flex flex-wrap items-start gap-1.5">
                      <form action={setEventStatusAction}>
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="status" value={e.status === "published" ? "draft" : "published"} />
                        <button className={actionBtn}>{e.status === "published" ? "Unpublish" : "Publish"}</button>
                      </form>
                      {e.status !== "archived" && (
                        <form action={setEventStatusAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value="archived" /><button className={actionBtn}>Archive</button></form>
                      )}
                      <details>
                        <summary className={`${actionBtn} inline-block cursor-pointer`}>Edit</summary>
                        <div className="mt-3 w-[min(42rem,85vw)]">
                          <EventForm e={e} districts={districts} />
                          <form action={deleteEventAction} className="mt-3">
                            <input type="hidden" name="id" value={e.id} />
                            <ConfirmButton message={`Delete “${e.title}” permanently?`} className={dangerBtn}>{e.source_url ? "Delete and block" : "Delete event"}</ConfirmButton>
                          </form>
                        </div>
                      </details>
                    </div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
}
