import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { withPerson } from "@/lib/db/joins";
import { Badge, GlassCard, PageTitle, actionBtn, dangerBtn, inputClass } from "@/components/admin/ui";
import { reviewRequestAction } from "../actions";

export const dynamic = "force-dynamic";

const TYPE_LABELS: Record<string, string> = {
  suggest_destination: "Suggest Destination",
  suggest_category: "Suggest Category",
  suggest_edit: "Suggest Edit",
  report_wrong_info: "Wrong Information",
  report_duplicate: "Duplicate",
  report_abuse: "Abuse Report",
  write_article: "Write Article",
};

export default async function AdminRequestsPage() {
  await requireRole("admin");
  const raw = await adminDb.list<Record<string, any>>("admin_requests");
  raw.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const requests = await withPerson(raw.slice(0, 50), "user_id", "user");

  return (
    <div>
      <PageTitle title="Requests" subtitle="User submissions and reports — every request enters this queue" />

      <div className="space-y-4">
        {requests.length === 0 && (
          <GlassCard className="py-16 text-center text-white/40">No requests yet.</GlassCard>
        )}
        {requests.map((r) => {
          const user = r.user as unknown as { full_name: string | null; email: string | null } | null;
          return (
            <GlassCard key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="sand">{TYPE_LABELS[r.type] ?? r.type}</Badge>
                    <Badge
                      tone={
                        r.status === "approved" ? "green"
                        : r.status === "rejected" ? "red"
                        : r.status === "merged" ? "sand"
                        : "orange"
                      }
                    >
                      {r.status}
                    </Badge>
                    <Badge tone={r.priority === "high" ? "red" : r.priority === "medium" ? "orange" : "neutral"}>
                      {r.priority}
                    </Badge>
                  </div>
                  <h3 className="mt-2 font-medium text-white">{r.title}</h3>
                  {r.description && <p className="mt-1 text-sm text-white/60">{r.description}</p>}
                  <p className="mt-2 text-xs text-white/40">
                    {user?.full_name ?? user?.email ?? "unknown"} · {new Date(r.created_at).toLocaleString()}
                  </p>
                  {r.admin_comment && (
                    <p className="mt-2 text-xs text-sand/80">Admin: {r.admin_comment}</p>
                  )}
                </div>
                {r.status === "pending" && (
                  <form action={reviewRequestAction} className="flex w-full max-w-xs flex-col gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <input name="admin_comment" placeholder="Comment (optional)" className={inputClass} />
                    <div className="flex gap-2">
                      <button type="submit" name="status" value="approved" className={actionBtn}>
                        Approve
                      </button>
                      <button type="submit" name="status" value="rejected" className={dangerBtn}>
                        Reject
                      </button>
                      <button type="submit" name="status" value="merged" className={actionBtn}>
                        Merge
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
}
