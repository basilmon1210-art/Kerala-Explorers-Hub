import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { withPerson } from "@/lib/db/joins";
import { Badge, ErrorBanner, GlassCard, PageTitle, actionBtn, dangerBtn, inputClass } from "@/components/admin/ui";
import { acceptBusinessSubmissionAction, rejectBusinessSubmissionAction } from "../content-actions";

export const dynamic = "force-dynamic";

export default async function BusinessSubmissionsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("admin");
  const { error } = await searchParams;
  const raw = await adminDb.list<Record<string, any>>("businesses");
  raw.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const rows = await withPerson(raw.slice(0, 100), "submitted_by", "submitter");
  const pending = rows.filter((r) => r.status === "pending").length;

  return (
    <div>
      <PageTitle title="Business Submissions" subtitle={`${pending} awaiting review · accepting one creates a pending listing you can complete and approve`} />
      <ErrorBanner message={error} />
      <div className="space-y-4">
        {rows.length === 0 && <GlassCard className="py-16 text-center text-white/40">No submissions yet.</GlassCard>}
        {rows.map((s) => (
          <GlassCard key={s.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium text-white">{s.name} <span className="ml-2 text-xs text-white/40">{s.kind}</span></p>
                <p className="mt-1 text-sm text-white/60">{s.address ?? "No address"}</p>
                <p className="mt-1 text-xs text-white/40">
                  {typeof s.latitude === "number" ? `${s.latitude}, ${s.longitude}` : "No coordinates"} ·{" "}
                  by {s.submitter?.full_name ?? s.submitter?.email ?? "unknown"} · {new Date(s.created_at).toLocaleDateString()}
                </p>
                {s.notes && <p className="mt-2 text-sm text-white/70">{s.notes}</p>}
                {(s.phone || s.website) && <p className="mt-1 text-xs text-white/50">{[s.phone, s.website].filter(Boolean).join(" · ")}</p>}
              </div>
              <Badge tone={s.status === "approved" ? "green" : s.status === "rejected" ? "red" : "orange"}>{s.status}</Badge>
            </div>
            {s.status === "pending" && (
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <form action={acceptBusinessSubmissionAction}>
                  <input type="hidden" name="id" value={s.id} />
                  <button type="submit" className={actionBtn}>Accept &amp; edit listing</button>
                </form>
                <form action={rejectBusinessSubmissionAction} className="flex gap-2">
                  <input type="hidden" name="id" value={s.id} />
                  <input name="reason" placeholder="Reason (optional)" className={`${inputClass} w-56`} />
                  <button type="submit" className={dangerBtn}>Reject</button>
                </form>
              </div>
            )}
            {s.status === "rejected" && s.rejection_reason && <p className="mt-3 text-xs text-white/40">Reason: {s.rejection_reason}</p>}
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
