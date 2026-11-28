import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { adminLookups } from "@/lib/admin/lookups";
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
import { deleteDestinationAction, setDestinationStatusAction } from "../actions";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

interface PageProps {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}

export default async function AdminDestinationsPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { q, status, page: pageParam } = await searchParams;
  const page = Math.max(1, Number(pageParam) || 1);

  // Admin-sized collection: fetch light fields once, filter + paginate in memory.
  const [all, lookups] = await Promise.all([
    adminDb.list<Record<string, any>>("destinations", {
      select: ["name", "slug", "status", "featured", "verified", "view_count", "rating", "district_id", "category_id", "content_type", "created_at"],
      ...(status && ["draft", "published", "archived"].includes(status) ? { where: [["status", "==", status]] } : {}),
    }),
    adminLookups(),
  ]);
  const districtName = new Map(lookups.districts.map((d) => [d.id, d.name]));
  const categoryName = new Map(lookups.categories.map((c) => [c.id, c.name]));
  const needle = q?.trim().toLowerCase();
  const filtered = all
    .filter((d) => !needle || String(d.name).toLowerCase().includes(needle))
    .sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  const count = filtered.length;
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div>
      <PageTitle
        title="Destinations"
        subtitle={`${count} destinations`}
        action={
          <Link
            href="/admin/destinations/new"
            className="rounded-xl bg-spice px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-spice-dark"
          >
            ＋ New Destination
          </Link>
        }
      />

      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search destinations…" className={`${inputClass} w-64`} />
        <select name="status" defaultValue={status ?? ""} className={inputClass}>
          <option value="">All statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <button type="submit" className={actionBtn}>Filter</button>
      </form>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Name</th>
              <th className={thClass}>District</th>
              <th className={thClass}>Category</th>
              <th className={thClass}>Status</th>
              <th className={thClass}>Views</th>
              <th className={thClass}>Rating</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className={`${tdClass} py-8 text-center text-white/40`}>
                  No destinations found.
                </td>
              </tr>
            )}
            {rows.map((d) => {
              const district = { name: districtName.get(d.district_id) };
              const category = { name: categoryName.get(d.category_id) };
              return (
                <tr key={d.id} className="hover:bg-white/5">
                  <td className={tdClass}>
                    <span className="font-medium text-white">{d.name}</span>
                    <span className="ml-2 space-x-1">
                      {d.featured && <Badge tone="sand">Featured</Badge>}
                      {d.verified && <Badge tone="green">✓</Badge>}
                      {d.content_type === "food" && <Badge tone="orange">Food</Badge>}
                    </span>
                  </td>
                  <td className={tdClass}>{district?.name ?? "—"}</td>
                  <td className={tdClass}>{category?.name ?? "—"}</td>
                  <td className={tdClass}>
                    <Badge tone={d.status === "published" ? "green" : d.status === "draft" ? "neutral" : "orange"}>
                      {d.status}
                    </Badge>
                  </td>
                  <td className={tdClass}>{d.view_count}</td>
                  <td className={tdClass}>{Number(d.rating) > 0 ? `★ ${Number(d.rating).toFixed(1)}` : "—"}</td>
                  <td className={tdClass}>
                    <div className="flex flex-wrap gap-1.5">
                      <Link href={`/admin/destinations/${d.id}`} className={actionBtn}>
                        Edit
                      </Link>
                      <Link href={`/destinations/${d.slug}`} className={actionBtn}>
                        Preview
                      </Link>
                      <form action={setDestinationStatusAction}>
                        <input type="hidden" name="id" value={d.id} />
                        <input
                          type="hidden"
                          name="status"
                          value={d.status === "published" ? "draft" : "published"}
                        />
                        <button type="submit" className={actionBtn}>
                          {d.status === "published" ? "Unpublish" : "Publish"}
                        </button>
                      </form>
                      {d.status !== "archived" && (
                        <form action={setDestinationStatusAction}>
                          <input type="hidden" name="id" value={d.id} />
                          <input type="hidden" name="status" value="archived" />
                          <button type="submit" className={actionBtn}>Archive</button>
                        </form>
                      )}
                      <form action={deleteDestinationAction}>
                        <input type="hidden" name="id" value={d.id} />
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

      {totalPages > 1 && (
        <div className="mt-4 flex items-center gap-2 text-sm text-white/60">
          {page > 1 && (
            <a className={actionBtn} href={`/admin/destinations?page=${page - 1}`}>← Prev</a>
          )}
          <span>Page {page} of {totalPages}</span>
          {page < totalPages && (
            <a className={actionBtn} href={`/admin/destinations?page=${page + 1}`}>Next →</a>
          )}
        </div>
      )}
    </div>
  );
}
