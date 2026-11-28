import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { loadProfile } from "@/lib/auth/users";
import { authorizeAdminAction, effectiveStatus, type Account } from "@/lib/auth/policy";
import { personBriefs } from "@/lib/db/joins";
import { Badge, ErrorBanner, GlassCard, PageTitle, actionBtn, dangerBtn, inputClass } from "@/components/admin/ui";
import ConfirmButton from "@/components/admin/ConfirmButton";
import { setUserRoleAction, setUserStatusAction } from "../../actions";
import { assignBadgeAction, reevaluateBadgesAction, revokeBadgeAction } from "../../badge-actions";

export const dynamic = "force-dynamic";

export default async function AdminUserDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const me = await requireRole("admin");
  const { id } = await params;
  const { error } = await searchParams;
  const user = await loadProfile(id);
  if (!user) notFound();
  const roleDoc = await adminDb.get<Record<string, any>>("roles", id);

  const [comments, photoCounts, stories, suggestions, businesses, grants, badges, activityOn, activityBy, recentComments] = await Promise.all([
    adminDb.count("comments", { where: [["user_id", "==", id]] }),
    Promise.all(["pending", "approved", "rejected", "unavailable"].map((s) => adminDb.count("destinationPhotos", { where: [["owner_uid", "==", id], ["status", "==", s]] }))),
    adminDb.count("articles", { where: [["author_id", "==", id]] }),
    adminDb.count("suggestions", { where: [["user_id", "==", id]] }),
    adminDb.count("businesses", { where: [["submitted_by", "==", id]] }),
    adminDb.list<Record<string, any>>("userBadges", { where: [["user_id", "==", id]] }),
    adminDb.list<Record<string, any>>("badges"),
    adminDb.list<Record<string, any>>("audit_logs", { where: [["record_id", "==", id]] }),
    adminDb.list<Record<string, any>>("audit_logs", { where: [["admin_id", "==", id]] }),
    adminDb.list<Record<string, any>>("comments", { where: [["user_id", "==", id]], select: ["comment", "created_at", "status"] }),
  ]);
  const people = await personBriefs([...activityOn, ...activityBy].map((a) => a.admin_id));
  const activity = [...activityOn, ...activityBy].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 25);
  const badgeById = new Map(badges.map((b) => [b.id, b]));

  // What may the CURRENT admin do to this user? (same policy the server actions enforce)
  const actor: Account = { id: me.id, role: me.role, status: me.status, is_super_admin: me.is_super_admin };
  const target: Account = { id, role: user.role, status: effectiveStatus(roleDoc), is_super_admin: user.is_super_admin };
  const can = (a: Parameters<typeof authorizeAdminAction>[2]) => authorizeAdminAction(actor, target, a).ok;
  const here = `/admin/users/${id}`;
  const eff = effectiveStatus(roleDoc);

  return (
    <div className="max-w-5xl">
      <PageTitle title={user.full_name || user.email || "User"} subtitle={user.email ?? ""} />
      <ErrorBanner message={error} />

      <div className="grid gap-4 md:grid-cols-2">
        <GlassCard>
          <h2 className="mb-3 text-sm font-semibold text-white">Account</h2>
          <dl className="space-y-1.5 text-sm text-white/70">
            <div className="flex gap-2"><dt className="w-28 text-white/40">Role</dt><dd><Badge tone={user.role === "admin" ? "orange" : "neutral"}>{user.role}</Badge> {user.is_super_admin && <Badge tone="orange">Super Administrator (protected)</Badge>}</dd></div>
            <div className="flex gap-2"><dt className="w-28 text-white/40">Status</dt><dd><Badge tone={eff === "active" ? "green" : eff === "suspended" ? "orange" : "red"}>{eff}</Badge></dd></div>
            {roleDoc?.status_reason && eff !== "active" && <div className="flex gap-2"><dt className="w-28 text-white/40">Reason</dt><dd>{roleDoc.status_reason}</dd></div>}
            {roleDoc?.suspended_until && eff === "suspended" && <div className="flex gap-2"><dt className="w-28 text-white/40">Until</dt><dd>{new Date(roleDoc.suspended_until).toLocaleString()}</dd></div>}
            <div className="flex gap-2"><dt className="w-28 text-white/40">Joined</dt><dd>{user.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}</dd></div>
            <div className="flex gap-2"><dt className="w-28 text-white/40">Last login</dt><dd>{user.last_login ? new Date(user.last_login).toLocaleString() : "Never"}</dd></div>
          </dl>
        </GlassCard>

        <GlassCard>
          <h2 className="mb-3 text-sm font-semibold text-white">Contributions</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm text-white/70">
            <div>Comments: <b className="text-white">{comments}</b></div>
            <div>Stories: <b className="text-white">{stories}</b></div>
            <div>Photos: <b className="text-white">{photoCounts[1]}</b> approved · {photoCounts[0]} pending · {photoCounts[2]} rejected · {photoCounts[3]} unavailable</div>
            <div>Suggestions: <b className="text-white">{suggestions}</b></div>
            <div>Business submissions: <b className="text-white">{businesses}</b></div>
          </dl>
        </GlassCard>
      </div>

      {user.is_super_admin ? (
        <GlassCard className="mt-4"><p className="text-sm text-white/70">The Super Administrator account is protected: its role and status cannot be changed by anyone through the application.</p></GlassCard>
      ) : (
        <GlassCard className="mt-4">
          <h2 className="mb-3 text-sm font-semibold text-white">Account controls</h2>
          {me.id === id && <p className="text-sm text-white/50">You cannot change your own account.</p>}
          {target.role === "admin" && !me.is_super_admin && <p className="text-sm text-white/50">Only the Super Administrator can manage administrator accounts.</p>}
          <div className="flex flex-wrap gap-6">
            {can("suspend") && eff !== "suspended" && eff !== "banned" && (
              <form action={setUserStatusAction} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="user_id" value={id} /><input type="hidden" name="status" value="suspended" /><input type="hidden" name="return_to" value={here} />
                <input name="reason" required placeholder="Reason" className={`${inputClass} w-48`} />
                <label className="text-xs text-white/50">Until (optional)<input name="suspended_until" type="datetime-local" className={`${inputClass} ml-1`} /></label>
                <ConfirmButton className={actionBtn} message="Suspend this user? They can browse but cannot post, upload or submit.">Suspend</ConfirmButton>
              </form>
            )}
            {can("ban") && eff !== "banned" && (
              <form action={setUserStatusAction} className="flex items-end gap-2">
                <input type="hidden" name="user_id" value={id} /><input type="hidden" name="status" value="banned" /><input type="hidden" name="return_to" value={here} />
                <input name="reason" required placeholder="Reason" className={`${inputClass} w-48`} />
                <ConfirmButton className={dangerBtn} message="Ban this user? They will be blocked from signing in.">Ban</ConfirmButton>
              </form>
            )}
            {can("restore") && eff !== "active" && (
              <form action={setUserStatusAction}>
                <input type="hidden" name="user_id" value={id} /><input type="hidden" name="status" value="active" /><input type="hidden" name="return_to" value={here} />
                <ConfirmButton className={actionBtn} message="Restore this account to active?">Restore account</ConfirmButton>
              </form>
            )}
            {target.role !== "admin" && (can("set_role_moderator") || can("set_role_user")) && (
              <form action={setUserRoleAction} className="flex items-end gap-2">
                <input type="hidden" name="user_id" value={id} /><input type="hidden" name="return_to" value={here} />
                <select name="role" defaultValue={user.role} className={inputClass}><option value="user">User</option><option value="moderator">Moderator</option></select>
                <button className={actionBtn}>Set role</button>
              </form>
            )}
          </div>
          {eff === "banned" && !me.is_super_admin && <p className="mt-3 text-xs text-white/40">Only the Super Administrator can lift a ban.</p>}
        </GlassCard>
      )}

      <GlassCard className="mt-4">
        <h2 className="mb-3 text-sm font-semibold text-white">Badges</h2>
        <div className="flex flex-wrap gap-2">
          {grants.filter((g) => !g.revoked).length === 0 && <p className="text-sm text-white/40">No badges.</p>}
          {grants.filter((g) => !g.revoked).map((g) => {
            const b = badgeById.get(g.badge_id);
            return (
              <form key={g.id} action={revokeBadgeAction} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1 text-sm text-white">
                <input type="hidden" name="user_id" value={id} /><input type="hidden" name="badge_id" value={g.badge_id} /><input type="hidden" name="return_to" value={here} />
                <span title={g.note ?? ""}>{b?.icon} {b?.name ?? "Deleted badge"}</span>
                <span className="text-[10px] text-white/40">{g.source}</span>
                <ConfirmButton className="text-xs text-red-300 hover:underline" message="Revoke this badge?">Revoke</ConfirmButton>
              </form>
            );
          })}
        </div>
        <form action={assignBadgeAction} className="mt-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="user_id" value={id} /><input type="hidden" name="return_to" value={here} />
          <select name="badge_id" required className={inputClass}>{badges.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.icon} {b.name}</option>)}</select>
          <input name="note" placeholder="Verification note" className={`${inputClass} w-64`} />
          <button className={actionBtn}>Assign badge</button>
        </form>
        <form action={reevaluateBadgesAction} className="mt-2"><input type="hidden" name="user_id" value={id} /><input type="hidden" name="return_to" value={here} /><button className="text-xs text-white/50 hover:underline">Re-run automatic badge rules</button></form>
      </GlassCard>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <GlassCard>
          <h2 className="mb-3 text-sm font-semibold text-white">Administrative history (actions on this user)</h2>
          <ul className="space-y-1.5 text-xs text-white/60">
            {activity.length === 0 && <li className="text-white/40">None.</li>}
            {activity.map((a) => (
              <li key={a.id}>{new Date(a.created_at).toLocaleString()} — <b className="text-white/80">{a.action}</b> by {people.get(a.admin_id)?.full_name ?? people.get(a.admin_id)?.email ?? a.admin_id}</li>
            ))}
          </ul>
        </GlassCard>
        <GlassCard>
          <h2 className="mb-3 text-sm font-semibold text-white">Recent comments</h2>
          <ul className="space-y-1.5 text-xs text-white/60">
            {recentComments.length === 0 && <li className="text-white/40">None.</li>}
            {recentComments.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8).map((c) => (
              <li key={c.id}>{new Date(c.created_at).toLocaleDateString()} · {c.status} · “{String(c.comment).slice(0, 80)}”</li>
            ))}
          </ul>
        </GlassCard>
      </div>
    </div>
  );
}
