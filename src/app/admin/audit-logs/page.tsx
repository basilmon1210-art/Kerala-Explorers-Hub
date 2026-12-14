import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { withPerson } from "@/lib/db/joins";
import { GlassCard, PageTitle, tableClass, tdClass, thClass, inputClass } from "@/components/admin/ui";
import Loading from "@/components/admin/Loading";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ action?: string; admin?: string; from?: string; to?: string }>;
}

export default async function AdminAuditLogsPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { action, admin, from, to } = await searchParams;
  const where: Array<[string, ">=" | "<=", unknown]> = [];
  if (from) where.push(["created_at", ">=", from]);
  if (to) where.push(["created_at", "<=", to]);
  const rawLogs = await adminDb.list<Record<string, any>>("audit_logs", {
    where,
    orderBy: [["created_at", "desc"]],
    limit: action ? 500 : 100,
  });
  const logs = await withPerson(
    (action ? rawLogs.filter((l) => String(l.action).toLowerCase().includes(action.toLowerCase())) : rawLogs).slice(0, 100),
    "admin_id",
    "admin",
  );

  // Filter by admin name on the client side since we're joining
  const filteredLogs = admin
    ? (logs ?? []).filter((log) => {
        const adminData = log.admin as unknown as { full_name: string | null; email: string | null } | null;
        return adminData?.full_name?.toLowerCase().includes(admin.toLowerCase()) ||
               adminData?.email?.toLowerCase().includes(admin.toLowerCase());
      })
    : (logs ?? []);

  return (
    <div>
      <PageTitle
        title="Audit Logs"
        subtitle="Append-only trail of every admin action — deletion is blocked by policy"
      />

      <form className="mb-4 flex flex-wrap gap-2">
        <input
          name="action"
          defaultValue={action}
          placeholder="Filter by action..."
          className={`${inputClass} w-48`}
        />
        <input
          name="admin"
          defaultValue={admin}
          placeholder="Filter by admin..."
          className={`${inputClass} w-48`}
        />
        <input
          name="from"
          defaultValue={from}
          type="date"
          placeholder="From date"
          className={`${inputClass}`}
        />
        <input
          name="to"
          defaultValue={to}
          type="date"
          placeholder="To date"
          className={`${inputClass}`}
        />
        <button type="submit" className="rounded-lg bg-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20">
          Filter
        </button>
        <a
          href="/admin/audit-logs"
          className="rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-white/60 transition-colors hover:bg-white/10"
        >
          Clear
        </a>
      </form>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>When</th>
              <th className={thClass}>Admin</th>
              <th className={thClass}>Action</th>
              <th className={thClass}>Table</th>
              <th className={thClass}>Record</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.length === 0 && (
              <tr>
                <td colSpan={5} className={`${tdClass} py-8 text-center text-white/40`}>
                  No audit entries found.
                </td>
              </tr>
            )}
            {filteredLogs.map((log) => {
              const adminData = log.admin as unknown as { full_name: string | null; email: string | null } | null;
              return (
                <tr key={log.id} className="hover:bg-white/5">
                  <td className={tdClass}>{new Date(log.created_at).toLocaleString()}</td>
                  <td className={tdClass}>{adminData?.full_name ?? adminData?.email ?? "system"}</td>
                  <td className={tdClass}>
                    <span className="text-sand">{log.action}</span>
                  </td>
                  <td className={tdClass}>{log.table_name}</td>
                  <td className={`${tdClass} font-mono text-xs`}>{log.record_id ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
}
