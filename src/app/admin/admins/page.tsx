import { requireSuperAdmin } from "@/lib/auth";
import { listProfiles } from "@/lib/auth/users";
import {
  Badge,
  GlassCard,
  PageTitle,
  actionBtn,
  tableClass,
  tdClass,
  thClass,
} from "@/components/admin/ui";
import { promoteToAdminAction, removeAdminAction } from "../actions";
import Loading from "@/components/admin/Loading";
import ConfirmButton from "@/components/admin/ConfirmButton";
import { ErrorBanner, Field, primaryBtn } from "@/components/admin/ui";
import type { Profile } from "@/types/entities";

export const dynamic = "force-dynamic";

export default async function AdminAdminsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const superAdmin = await requireSuperAdmin();
  const everyone = await listProfiles();
  const byId = new Map(everyone.map((u) => [u.id, u]));
  const adminList = everyone
    .filter((u) => u.role === "admin" || u.role === "moderator")
    .sort((a, b) => (b.promoted_at ?? "").localeCompare(a.promoted_at ?? ""))
    .map((u) => {
      const by = u.promoted_by ? byId.get(u.promoted_by) : null;
      return { ...u, promoted_by_user: by ? { id: by.id, full_name: by.full_name, username: by.username } : null };
    });

  return (
    <div>
      <PageTitle title="Administrators" subtitle={`${adminList.length} admin/moderator accounts · only the Super Administrator can add or remove administrators`} />
      <ErrorBanner message={error} />

      <GlassCard className="mb-6">
        <form action={promoteToAdminAction} className="flex flex-wrap items-end gap-3">
          <Field label="Add administrator by email" name="email" type="email" required placeholder="person@example.com" />
          <button type="submit" className={primaryBtn}>Make administrator</button>
        </form>
        <p className="mt-3 text-xs text-white/40">
          Administrators can manage content, moderate and suspend/ban regular users. They cannot manage other administrators, lift bans, or touch the Super Administrator.
        </p>
      </GlassCard>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Avatar</th>
              <th className={thClass}>Name</th>
              <th className={thClass}>Email</th>
              <th className={thClass}>Role</th>
              <th className={thClass}>Promoted By</th>
              <th className={thClass}>Promoted Date</th>
              <th className={thClass}>Status</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {adminList.length === 0 && (
              <tr>
                <td colSpan={8} className={`${tdClass} py-8 text-center text-white/40`}>
                  No administrators found.
                </td>
              </tr>
            )}
            {adminList.map((admin) => (
              <tr key={admin.id} className="hover:bg-white/5">
                <td className={tdClass}>
                  {admin.avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={admin.avatar_url}
                      alt={admin.full_name || "Admin"}
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-sm font-medium text-white">
                      {(admin.full_name || admin.email || "?").charAt(0).toUpperCase()}
                    </div>
                  )}
                </td>
                <td className={tdClass}>
                  <span className="font-medium text-white">{admin.full_name ?? "—"}</span>
                  {admin.username && <span className="ml-1 text-white/40">@{admin.username}</span>}
                  {admin.is_super_admin && (
                    <Badge tone="orange">Super Admin</Badge>
                  )}
                </td>
                <td className={tdClass}>{admin.email ?? "—"}</td>
                <td className={tdClass}>
                  <Badge tone={admin.role === "admin" ? "orange" : "sand"}>
                    {admin.role}
                  </Badge>
                </td>
                <td className={tdClass}>
                  {admin.promoted_by_user ? (
                    <span className="text-white/80">
                      {admin.promoted_by_user.full_name || admin.promoted_by_user.username || "Unknown"}
                    </span>
                  ) : (
                    <span className="text-white/40">System</span>
                  )}
                </td>
                <td className={tdClass}>
                  {admin.promoted_at ? new Date(admin.promoted_at).toLocaleDateString() : "—"}
                </td>
                <td className={tdClass}>
                  <Badge tone={admin.status === "active" ? "green" : admin.status === "suspended" ? "orange" : "red"}>
                    {admin.status}
                  </Badge>
                </td>
                <td className={tdClass}>
                  <div className="flex flex-wrap items-center gap-2">
                  <a href={`/admin/users/${admin.id}`} className={actionBtn}>Activity</a>
                  {admin.id === superAdmin.id ? (
                    <span className="text-xs text-white/40">You (Super Admin)</span>
                  ) : admin.is_super_admin ? (
                    <span className="text-xs text-white/40">Super Admin</span>
                  ) : admin.role === "user" ? (
                    <form action={promoteToAdminAction}>
                      <input type="hidden" name="user_id" value={admin.id} />
                      <button type="submit" className={actionBtn}>
                        Promote to Admin
                      </button>
                    </form>
                  ) : (
                    <form action={removeAdminAction}>
                      <input type="hidden" name="user_id" value={admin.id} />
                      <ConfirmButton
                        className="rounded-lg border border-red-400/30 px-2.5 py-1 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/10"
                        message={`Remove admin privileges from ${admin.full_name || admin.email}?`}
                      >
                        Remove Admin
                      </ConfirmButton>
                    </form>
                  )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
}
