import { requireRole } from "@/lib/auth";
import {adminDb} from "@/lib/firebase/firestore";
import { listProfiles } from "@/lib/auth/users";
import {
  Badge,
  GlassCard,
  PageTitle,
  actionBtn,
  inputClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/admin/ui";
import Loading from "@/components/admin/Loading";
import type { Profile } from "@/types/entities";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

interface PageProps {
  searchParams: Promise<{ q?: string; role?: string; status?: string; after?:string;before?:string;page?: string; error?: string }>;
}

export default async function AdminUsersPage({ searchParams }: PageProps) {
  const me = await requireRole("admin");
  const { q, role, status, after,before,page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  const fast=!q&&!role&&!status&&(page===1||!!before||!!after);
  const dir=before?"asc":"desc";
  const cursor=before||after;
  let users:Profile[]=await listProfiles(fast?{orderBy:[["created_at",dir],["__name__",dir]],limit:PAGE_SIZE,startAfter:cursor?JSON.parse(cursor):undefined}:{});
  const link=(n:number,row:Profile)=>"/admin/users?"+new URLSearchParams({page:String(n),q:q??"",status:status??"",role:role??"",...(fast&&row?{[n>page?"after":"before"]:JSON.stringify([row.created_at,row.id])}:{})});

  const needle = q?.trim().toLowerCase();
  if (needle) {
    users = users.filter((u) =>
      [u.full_name, u.email, u.username].some((v) => v?.toLowerCase().includes(needle)),
    );
  }
  if (role && ["admin", "moderator", "user"].includes(role)) users = users.filter((u) => u.role === role);
  if (status && ["active", "suspended", "banned"].includes(status)) users = users.filter((u) => u.status === status);
  const count = fast?await adminDb.count("users"):users.length;
  if(!fast)users = users.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div>
      <PageTitle title="Users" subtitle={`${count} registered accounts`} />

      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search name, email, username…" className={`${inputClass} w-64`} />
        <select name="role" defaultValue={role ?? ""} className={inputClass}>
          <option value="">All roles</option>
          <option value="admin">Admin</option>
          <option value="moderator">Moderator</option>
          <option value="user">User</option>
        </select>
        <select name="status" defaultValue={status ?? ""} className={inputClass}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="banned">Banned</option>
        </select>
        <button type="submit" className={actionBtn}>Filter</button>
      </form>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Name</th>
              <th className={thClass}>Email</th>
              <th className={thClass}>Role</th>
              <th className={thClass}>Status</th>
              <th className={thClass}>Joined</th>
              <th className={thClass}>Last Login</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr>
                <td colSpan={7} className={`${tdClass} py-8 text-center text-white/40`}>
                  No users found.
                </td>
              </tr>
            )}
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-white/5">
                <td className={tdClass}>
                  <span className="font-medium text-white">{u.full_name ?? "—"}</span>
                  {u.username && <span className="ml-1 text-white/40">@{u.username}</span>}
                </td>
                <td className={tdClass}>{u.email ?? "—"}</td>
                <td className={tdClass}>
                  <Badge tone={u.role === "admin" ? "orange" : u.role === "moderator" ? "sand" : "neutral"}>
                    {u.role}
                  </Badge>
                </td>
                <td className={tdClass}>
                  <Badge tone={u.status === "active" ? "green" : u.status === "suspended" ? "orange" : "red"}>
                    {u.status}
                  </Badge>
                  {u.is_super_admin && <span className="ml-1"><Badge tone="orange">super admin</Badge></span>}
                </td>
                <td className={tdClass}>{new Date(u.created_at).toLocaleDateString()}</td>
                <td className={tdClass}>
                  {u.last_login ? new Date(u.last_login).toLocaleString() : "Never"}
                </td>
                <td className={tdClass}>
                  <a href={`/admin/users/${u.id}`} className={actionBtn}>Manage →</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassCard>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center gap-2 text-sm text-white/60">
          {page > 1 && (
            <a className={actionBtn} href={link(page-1,users[0])}>
              ← Prev
            </a>
          )}
          <span>Page {page} of {totalPages}</span>
          {page < totalPages && (
            <a className={actionBtn} href={link(page+1,users[users.length-1])}>
              Next →
            </a>
          )}
        </div>
      )}
    </div>
  );
}
