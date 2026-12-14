import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { mapById, personBriefs, withPerson } from "@/lib/db/joins";
import {
  Badge,
  GlassCard,
  PageTitle,
  actionBtn,
  dangerBtn,
  inputClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/admin/ui";
import { setCommentStatusAction } from "../actions";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ q?: string; status?: string }>;
}

export default async function AdminCommentsPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { q, status } = await searchParams;

  const statusFilter = status && ["pending", "approved", "hidden", "spam", "active", "removed"].includes(status);
  let rows = await adminDb.list<Record<string, any>>("comments", {
    ...(!q?{limit:50,orderBy:[["created_at","desc"]] as [string,"desc"][]}:{}),
    ...(statusFilter ? { where: [["status", "==", status]] } : {}),
  });
  if (q) rows = rows.filter((c) => String(c.comment).toLowerCase().includes(q.toLowerCase()));
  rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  rows = rows.slice(0, 50);
  const [withUser, dests, arts] = await Promise.all([
    withPerson(rows, "user_id", "user"),
    mapById<{ name: string }>("destinations", rows.map((c) => c.destination_id)),
    mapById<{ title: string }>("articles", rows.map((c) => c.article_id)),
  ]);
  // Moderation history for the comments on this page (in-queries of 30).
  const ids = rows.map((r) => r.id);
  const historyRows = (
    await Promise.all(
      Array.from({ length: Math.ceil(ids.length / 30) }, (_, i) =>
        adminDb.list<Record<string, any>>("moderation", { where: [["subject_type", "==", "comment"], ["subject_id", "in", ids.slice(i * 30, i * 30 + 30)]] }),
      ),
    )
  ).flat();
  const staff = await personBriefs(historyRows.map((h) => h.reviewed_by));
  const history = new Map<string, Array<Record<string, any>>>();
  for (const h of historyRows) history.set(h.subject_id, [...(history.get(h.subject_id) ?? []), h]);
  const comments: Array<Record<string, any>> = withUser.map((c) => ({
    ...c,
    destination: c.destination_id ? { name: dests.get(c.destination_id)?.name } : null,
    article: c.article_id ? { title: arts.get(c.article_id)?.title } : null,
  }));

  return (
    <div>
      <PageTitle title="Comments" subtitle="Moderate community discussion" />

      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search comments…" className={`${inputClass} w-64`} />
        <select name="status" defaultValue={status ?? ""} className={inputClass}>
          <option value="">All</option>
          <option value="active">Active</option>
          <option value="hidden">Hidden</option>
          <option value="removed">Removed</option>
          <option value="pending">Pending</option>
          <option value="spam">Spam</option>
        </select>
        <button type="submit" className={actionBtn}>Filter</button>
      </form>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Comment</th>
              <th className={thClass}>By</th>
              <th className={thClass}>On</th>
              <th className={thClass}>Status</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {comments.length === 0 && (
              <tr>
                <td colSpan={5} className={`${tdClass} py-8 text-center text-white/40`}>
                  No comments found.
                </td>
              </tr>
            )}
            {comments.map((c) => {
              const user = c.user as unknown as { full_name: string | null; email: string | null } | null;
              const destination = c.destination as unknown as { name: string } | null;
              const article = c.article as unknown as { title: string } | null;
              return (
                <tr key={c.id} className="hover:bg-white/5">
                  <td className={`${tdClass} max-w-sm`}>
                    <p className="line-clamp-2">{c.comment}</p>
                    <p className="mt-1 text-[11px] text-white/40">Posted {new Date(c.created_at).toLocaleString()}{c.edited_at ? ` · edited ${new Date(c.edited_at).toLocaleString()}` : ""}</p>
                    {(history.get(c.id) ?? []).length > 0 && (
                      <details className="mt-1 text-[11px] text-white/50">
                        <summary className="cursor-pointer">Moderation history ({history.get(c.id)!.length})</summary>
                        <ul className="mt-1 space-y-0.5">
                          {history.get(c.id)!.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).map((h) => (
                            <li key={h.id}>{new Date(h.created_at).toLocaleString()} — {h.action} by {staff.get(h.reviewed_by)?.full_name ?? staff.get(h.reviewed_by)?.email ?? h.reviewed_by}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                  <td className={tdClass}>{user?.full_name ?? user?.email ?? "—"}</td>
                  <td className={tdClass}>{destination?.name ?? article?.title ?? "—"}</td>
                  <td className={tdClass}>
                    <Badge
                      tone={
                        c.status === "active" || c.status === "approved" ? "green"
                        : c.status === "pending" ? "orange"
                        : c.status === "spam" || c.status === "removed" ? "red"
                        : "neutral"
                      }
                    >
                      {c.status}
                    </Badge>
                  </td>
                  <td className={tdClass}>
                    <div className="flex flex-wrap gap-1.5">
                      {c.status !== "approved" && (
                        <form action={setCommentStatusAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="status" value="approved" />
                          <button type="submit" className={actionBtn}>Approve</button>
                        </form>
                      )}
                      {c.status !== "hidden" && (
                        <form action={setCommentStatusAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="status" value="hidden" />
                          <button type="submit" className={actionBtn}>Hide</button>
                        </form>
                      )}
                      {c.status !== "spam" && (
                        <form action={setCommentStatusAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="status" value="spam" />
                          <button type="submit" className={actionBtn}>Spam</button>
                        </form>
                      )}
                      <form action={setCommentStatusAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="status" value="delete" />
                        <button type="submit" className={dangerBtn}>Delete</button>
                      </form>
                    </div>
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
