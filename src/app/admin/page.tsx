import { unstable_rethrow } from "next/navigation";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { GlassCard, PageTitle, StatCard } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

function fallback<T>(value: T) {
  return (err: unknown) => {
    unstable_rethrow(err);
    return value;
  };
}

export default async function AdminDashboardPage() {
  await requireRole("admin");

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const c = (col: string, where?: Array<[string, "==" | ">=", unknown]>) =>
    adminDb.count(col, { where }).catch(fallback(0));

  const [
    totalUsers, newUsersToday, totalDestinations, publishedDestinations, pendingArticles,
    pendingPhotos, pendingComments, totalComments, pendingRequests, viewRows,
  ] = await Promise.all([
    c("users"),
    c("users", [["created_at", ">=", todayStart.toISOString()]]),
    c("destinations"),
    c("destinations", [["status", "==", "published"]]),
    c("articles", [["status", "==", "pending"]]),
    c("community_photos", [["approved", "==", false], ["rejected_reason", "==", null]]),
    c("comments", [["status", "==", "pending"]]),
    c("comments"),
    c("admin_requests", [["status", "==", "pending"]]),
    adminDb.list<{ name: string; view_count?: number }>("destinations", { select: ["name", "view_count"] }).catch(fallback([])),
  ]);

  const totalViews = viewRows.reduce((n, d) => n + (d.view_count ?? 0), 0);
  const topDestination = [...viewRows].sort((a, b) => (b.view_count ?? 0) - (a.view_count ?? 0))[0] ?? null;
  const [newestUser, recentLogs] = await Promise.all([
    adminDb
      .list<{ email?: string; created_at: string }>("users", { orderBy: [["created_at", "desc"]], limit: 1 })
      .then(async ([u]) => {
        if (!u) return null;
        const prof = await adminDb.get<{ full_name?: string }>("userProfiles", u.id);
        return { full_name: prof?.full_name ?? null, email: u.email ?? null, created_at: u.created_at };
      })
      .catch(fallback(null)),
    adminDb
      .list<{ action: string; table_name: string; created_at: string }>("audit_logs", { orderBy: [["created_at", "desc"]], limit: 8 })
      .catch(fallback([])),
  ]);

  return (
    <div>
      <PageTitle
        title="Dashboard"
        subtitle="Live overview of the Kerala Explorer platform"
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total Users" value={totalUsers} />
        <StatCard label="New Users Today" value={newUsersToday} />
        <StatCard
          label="Destinations"
          value={totalDestinations}
          hint={`${publishedDestinations} published`}
        />
        <StatCard label="Destination Views" value={totalViews} />
        <StatCard label="Total Comments" value={totalComments} />
        <StatCard label="Pending Articles" value={pendingArticles} hint="Awaiting review" />
        <StatCard label="Pending Photos" value={pendingPhotos} hint="Approval queue" />
        <StatCard label="Pending Comments" value={pendingComments} />
        <StatCard label="Pending Requests" value={pendingRequests} />
        <StatCard
          label="Most Viewed"
          value={topDestination?.name ?? "—"}
          hint={topDestination ? `${topDestination.view_count} views` : undefined}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <GlassCard>
          <h2 className="font-display text-lg font-semibold">Recent Activity</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {recentLogs.length === 0 && (
              <li className="text-white/40">No audit activity yet.</li>
            )}
            {recentLogs.map((log) => (
              <li key={log.id} className="flex items-center justify-between gap-3">
                <span className="text-white/80">
                  <span className="text-sand">{log.action}</span> on {log.table_name}
                </span>
                <span className="shrink-0 text-xs text-white/40">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </GlassCard>

        <GlassCard>
          <h2 className="font-display text-lg font-semibold">Quick Actions</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <Link href="/admin/destinations/new" className="rounded-2xl border border-white/10 bg-white/5 p-4 transition-colors hover:bg-white/10">
              ＋ New Destination
            </Link>
            <Link href="/admin/photos" className="rounded-2xl border border-white/10 bg-white/5 p-4 transition-colors hover:bg-white/10">
              🖼 Review Photos ({pendingPhotos})
            </Link>
            <Link href="/admin/articles" className="rounded-2xl border border-white/10 bg-white/5 p-4 transition-colors hover:bg-white/10">
              📝 Review Articles ({pendingArticles})
            </Link>
            <Link href="/admin/requests" className="rounded-2xl border border-white/10 bg-white/5 p-4 transition-colors hover:bg-white/10">
              📥 Requests ({pendingRequests})
            </Link>
          </div>
          {newestUser && (
            <p className="mt-4 text-xs text-white/50">
              Newest user: <span className="text-white/80">{newestUser.full_name ?? newestUser.email}</span>{" "}
              · {new Date(newestUser.created_at).toLocaleDateString()}
            </p>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
