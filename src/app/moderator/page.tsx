import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { mapById } from "@/lib/db/joins";
import LogoutButton from "@/components/admin/LogoutButton";
import {
  Badge,
  GlassCard,
  PageTitle,
  StatCard,
  actionBtn,
  dangerBtn,
} from "@/components/admin/ui";
import { approvePhotoAction, rejectPhotoAction } from "@/app/admin/photo-actions";
import {
  setArticleStatusAction,
  setCommentStatusAction,
  dismissReportAction,
} from "@/app/admin/actions";
import Link from "next/link";

export const dynamic = "force-dynamic";

/** Moderator dashboard — review queues only; no user/role management. */
export default async function ModeratorPage() {
  const profile = await requireRole("admin", "moderator");
  const [articlesRaw, photosRaw, reportsRaw] = await Promise.all([
    adminDb.list<Record<string, any>>("articles", { where: [["status", "==", "pending"]], select: ["title", "created_at"] }),
    adminDb.list<Record<string, any>>("destinationPhotos", { where: [["status", "==", "pending"]] }),
    adminDb.list<Record<string, any>>("reports", { where: [["status", "==", "open"]] }),
  ]);
  const byCreated = (a: Record<string, any>, b: Record<string, any>) => String(a.created_at ?? a.submitted_at).localeCompare(String(b.created_at ?? b.submitted_at));
  const pendingArticles = articlesRaw.sort(byCreated).slice(0, 10);
  const pendingPhotos = photosRaw.sort(byCreated).slice(0, 9);
  const reportRows = reportsRaw.sort(byCreated).slice(0, 10);
  const reportedComments = await mapById<Record<string, any>>("comments", reportRows.map((r) => r.comment_id));
  const openReports: Array<Record<string, any>> = reportRows.map((r) => ({ ...r, comment: reportedComments.get(r.comment_id) ?? null }));

  return (
    <div className="min-h-screen bg-[#0b0f0d] px-4 py-8 text-white lg:px-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-sand/70">Moderator</p>
            <h1 className="mt-1 font-display text-2xl font-semibold">
              Welcome, {profile.full_name ?? profile.email}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/" className="text-sm text-white/60 hover:text-sand">View site ↗</Link>
            <LogoutButton className={actionBtn} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <StatCard label="Pending Articles" value={pendingArticles.length} />
          <StatCard label="Pending Photos" value={pendingPhotos.length} />
          <StatCard label="Reported Comments" value={openReports?.length ?? 0} />
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <GlassCard>
            <PageTitle title="Articles queue" />
            <ul className="space-y-3">
              {pendingArticles.length === 0 && (
                <li className="text-sm text-white/40">Nothing pending.</li>
              )}
              {pendingArticles.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-white/80">{a.title}</span>
                  <span className="flex gap-1.5">
                    <form action={setArticleStatusAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="status" value="published" />
                      <button type="submit" className={actionBtn}>Approve</button>
                    </form>
                    <form action={setArticleStatusAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="status" value="rejected" />
                      <button type="submit" className={dangerBtn}>Reject</button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          </GlassCard>

          <GlassCard>
            <PageTitle title="Reported Comments" />
            <ul className="space-y-3">
              {openReports.length === 0 && (
                <li className="text-sm text-white/40">No open reports.</li>
              )}
              {openReports.map((rep) => {
                const c = rep.comment as unknown as { id: string; comment: string } | null;
                return (
                  <li key={rep.id} className="flex flex-col gap-1.5 rounded-xl bg-white/5 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase tracking-wider text-spice">{rep.reason}</span>
                      <span className="text-white/40">{new Date(rep.created_at).toLocaleDateString()}</span>
                    </div>
                    <p className="line-clamp-2 text-white/90">&quot;{c?.comment ?? "Comment removed"}&quot;</p>
                    {rep.details && <p className="italic text-white/60">Note: {rep.details}</p>}
                    <div className="mt-1 flex items-center justify-end gap-1.5">
                      <form action={dismissReportAction}>
                        <input type="hidden" name="reportId" value={rep.id} />
                        <button type="submit" className={actionBtn}>Dismiss</button>
                      </form>
                      {c && (
                        <form action={setCommentStatusAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="reportId" value={rep.id} />
                          <input type="hidden" name="status" value="removed" />
                          <button type="submit" className={dangerBtn}>Remove Comment</button>
                        </form>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </GlassCard>
        </div>

        <GlassCard className="mt-4">
          <PageTitle title="Photo queue" />
          {pendingPhotos.length === 0 ? (
            <p className="text-sm text-white/40">Nothing pending.</p>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {pendingPhotos.map((p) => (
                <div key={p.id} className="overflow-hidden rounded-2xl border border-white/10">
                  {/* Streamed from the contributor's own Drive for staff only; never stored. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/admin/photos/${p.id}/preview`} alt={p.caption ?? ""} loading="lazy" className="h-28 w-full object-cover" />
                  <div className="flex flex-col gap-1.5 p-2">
                    <form action={approvePhotoAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="return_to" value="/moderator" />
                      <button type="submit" className={actionBtn}>Approve</button>
                    </form>
                    <form action={rejectPhotoAction} className="flex gap-1">
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="return_to" value="/moderator" />
                      <input name="reason" required placeholder="Reason" className="w-20 rounded-lg border border-white/10 bg-white/5 px-2 text-xs text-white" />
                      <button type="submit" className={dangerBtn}>✕</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        {profile.role === "admin" && (
          <p className="mt-6 text-sm text-white/50">
            You are an admin — the full console is at{" "}
            <Link href="/admin" className="text-sand hover:text-white">/admin</Link>.
          </p>
        )}
      </div>
    </div>
  );
}
