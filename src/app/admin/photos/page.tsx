import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { mapById, withPerson } from "@/lib/db/joins";
import { badgesForUsers } from "@/lib/badges/lookup";
import { Badge, ErrorBanner, GlassCard, PageTitle, actionBtn, dangerBtn, inputClass } from "@/components/admin/ui";
import { approvePhotoAction, checkPhotoAction, rejectPhotoAction, removePhotoAction } from "../photo-actions";
import type { PhotoDoc, PhotoStatus } from "@/lib/drive/photos";

export const dynamic = "force-dynamic";
const STATUSES: PhotoStatus[] = ["pending", "approved", "unavailable", "rejected"];
const PAGE_SIZE = 24;

export default async function AdminPhotosPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string; error?: string }> }) {
  await requireRole("admin", "moderator");
  const sp = await searchParams;
  const status = (STATUSES as string[]).includes(sp.status ?? "") ? (sp.status as PhotoStatus) : "pending";
  const page = Math.max(1, Number(sp.page) || 1);

  const [all, counts] = await Promise.all([
    adminDb.list<PhotoDoc>("destinationPhotos", { where: [["status", "==", status]] }),
    Promise.all(STATUSES.map((s) => adminDb.count("destinationPhotos", { where: [["status", "==", s]] }))),
  ]);
  all.sort((a, b) => (status === "pending" ? a.submitted_at.localeCompare(b.submitted_at) : b.submitted_at.localeCompare(a.submitted_at)));
  const rows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const [withOwner, dests, badges] = await Promise.all([
    withPerson(rows as Array<PhotoDoc & Record<string, any>>, "owner_uid", "owner"),
    mapById<{ name: string; slug: string }>("destinations", rows.map((r) => r.destination_id)),
    badgesForUsers(rows.map((r) => r.owner_uid), adminDb),
  ]);
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));

  return (
    <div>
      <PageTitle title="Community Photos" subtitle="Photos stay in each contributor’s own Google Drive. Approving makes the photo viewable via Drive; rejecting or removing never deletes the file." />
      <ErrorBanner message={sp.error} />

      <div className="mb-5 flex flex-wrap gap-2">
        {STATUSES.map((s, i) => (
          <a key={s} href={`/admin/photos?status=${s}`} className={`${actionBtn} ${s === status ? "!bg-spice !text-white" : ""}`}>
            {s[0].toUpperCase() + s.slice(1)} ({counts[i]})
          </a>
        ))}
      </div>

      {rows.length === 0 && <GlassCard className="py-16 text-center text-white/40">No {status} photos.</GlassCard>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {withOwner.map((p) => {
          const d = dests.get(p.destination_id);
          const owner = p.owner as { full_name?: string; email?: string } | null;
          return (
            <GlassCard key={p.id} className="flex flex-col gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/admin/photos/${p.id}/preview`} alt={p.caption ?? "Submitted photo"} loading="lazy" className="h-56 w-full rounded-lg bg-black/20 object-contain" />
              <div className="space-y-1 text-sm">
                <p className="font-medium text-white">{d?.name ?? "Unknown destination"}</p>
                {p.caption && <p className="text-white/70">“{p.caption}”</p>}
                <p className="text-xs text-white/50">
                  By {owner?.full_name ?? "Unknown"} · {owner?.email ?? "no email"}
                  {(badges.get(p.owner_uid) ?? []).map((b) => <span key={b.id} title={b.name} className="ml-1">{b.icon}</span>)}
                </p>
                <p className="text-xs text-white/40">
                  {p.mime_type} · {(p.size_bytes / 1024).toFixed(0)} KB · submitted {new Date(p.submitted_at).toLocaleDateString()}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={p.availability === "available" ? "green" : "red"}>Drive: {p.availability}</Badge>
                  {p.removed_by_admin && <Badge tone="orange">removed by staff</Badge>}
                </div>
                {p.rejection_reason && <p className="text-xs text-white/50">Reason: {p.rejection_reason}</p>}
              </div>

              <div className="mt-auto flex flex-wrap items-end gap-2">
                {p.status === "pending" && (
                  <form action={approvePhotoAction}><input type="hidden" name="id" value={p.id} /><button className={actionBtn}>Approve</button></form>
                )}
                {(p.status === "pending" || p.status === "approved" || p.status === "unavailable") && (
                  <form action={checkPhotoAction}><input type="hidden" name="id" value={p.id} /><button className={actionBtn}>Check Drive</button></form>
                )}
                {p.status === "approved" && (
                  <form action={removePhotoAction} className="flex gap-1.5">
                    <input type="hidden" name="id" value={p.id} />
                    <input name="reason" placeholder="Reason (optional)" className={`${inputClass} w-36`} />
                    <button className={dangerBtn}>Remove from site</button>
                  </form>
                )}
                {p.status !== "rejected" && p.status !== "approved" && (
                  <form action={rejectPhotoAction} className="flex gap-1.5">
                    <input type="hidden" name="id" value={p.id} />
                    <input name="reason" required placeholder="Rejection reason" className={`${inputClass} w-40`} />
                    <button className={dangerBtn}>Reject</button>
                  </form>
                )}
              </div>
            </GlassCard>
          );
        })}
      </div>

      {pages > 1 && (
        <div className="mt-5 flex items-center gap-2 text-sm text-white/60">
          {page > 1 && <a className={actionBtn} href={`/admin/photos?status=${status}&page=${page - 1}`}>← Prev</a>}
          <span>Page {page} of {pages}</span>
          {page < pages && <a className={actionBtn} href={`/admin/photos?status=${status}&page=${page + 1}`}>Next →</a>}
        </div>
      )}
    </div>
  );
}
