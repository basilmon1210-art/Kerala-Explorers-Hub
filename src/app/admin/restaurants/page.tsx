import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import {
  Badge, ErrorBanner, GlassCard, PageTitle, actionBtn, dangerBtn, inputClass, primaryBtn, tableClass, tdClass, thClass,
} from "@/components/admin/ui";
import { deleteRestaurantAction, setRestaurantApprovalAction } from "../content-actions";
import type { Restaurant } from "@/types/entities";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 25;

export default async function AdminRestaurantsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; approval?: string; page?: string; error?: string }>;
}) {
  await requireRole("admin");
  const { q, approval, page: pageParam, error } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);
  const all = await adminDb.list<Restaurant>("restaurants", {
    ...(approval && ["pending", "approved", "rejected"].includes(approval) ? { where: [["approval_status", "==", approval]] } : {}),
  });
  const needle = q?.trim().toLowerCase();
  const rows = all
    .filter((x) => !needle || x.name.toLowerCase().includes(needle) || (x.address ?? "").toLowerCase().includes(needle))
    .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const slice = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div>
      <PageTitle
        title="Restaurants"
        subtitle={`${rows.length} listings`}
        action={<Link href="/admin/restaurants/new" className={primaryBtn}>＋ New Restaurant</Link>}
      />
      <ErrorBanner message={error} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search name or address…" className={`${inputClass} w-64`} />
        <select name="approval" defaultValue={approval ?? ""} className={inputClass}>
          <option value="">All</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <button type="submit" className={actionBtn}>Filter</button>
      </form>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Name</th>
              <th className={thClass}>Address</th>
              <th className={thClass}>Coordinates</th>
              <th className={thClass}>Status</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {slice.length === 0 && <tr><td colSpan={5} className={`${tdClass} py-8 text-center text-white/40`}>No listings found.</td></tr>}
            {slice.map((x) => (
              <tr key={x.id} className="hover:bg-white/5">
                <td className={tdClass}>
                  <span className="font-medium text-white">{x.name}</span>
                  {x.verified && <span className="ml-2"><Badge tone="green">✓</Badge></span>}
                </td>
                <td className={tdClass}>{x.address ?? "—"}</td>
                <td className={tdClass}>{x.geohash ? `${x.latitude?.toFixed(4)}, ${x.longitude?.toFixed(4)}` : <Badge tone="orange">Missing</Badge>}</td>
                <td className={tdClass}><Badge tone={x.approval_status === "approved" ? "green" : x.approval_status === "rejected" ? "red" : "orange"}>{x.approval_status}</Badge></td>
                <td className={tdClass}>
                  <div className="flex flex-wrap gap-1.5">
                    <Link href={`/admin/restaurants/${x.id}`} className={actionBtn}>Edit</Link>
                    {x.approval_status !== "approved" && (
                      <form action={setRestaurantApprovalAction}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="status" value="approved" /><button type="submit" className={actionBtn}>Approve</button></form>
                    )}
                    {x.approval_status !== "rejected" && (
                      <form action={setRestaurantApprovalAction}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="status" value="rejected" /><button type="submit" className={actionBtn}>Reject</button></form>
                    )}
                    <form action={deleteRestaurantAction}><input type="hidden" name="id" value={x.id} /><button type="submit" className={dangerBtn}>Delete</button></form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassCard>

      {pages > 1 && (
        <div className="mt-4 flex items-center gap-2 text-sm text-white/60">
          {page > 1 && <a className={actionBtn} href={`/admin/restaurants?page=${page - 1}`}>← Prev</a>}
          <span>Page {page} of {pages}</span>
          {page < pages && <a className={actionBtn} href={`/admin/restaurants?page=${page + 1}`}>Next →</a>}
        </div>
      )}
    </div>
  );
}
