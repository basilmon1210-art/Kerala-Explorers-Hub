import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { Breadcrumbs, Toolbar } from "@/components/admin/Folders";
import { Badge, ErrorBanner, GlassCard, PageTitle, actionBtn, inputClass, primaryBtn, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { matchesQuery } from "@/lib/admin/folders";
import type { Category, Subcategory } from "@/types/entities";

export const dynamic = "force-dynamic";

type D = { name: string; slug: string; status: string; featured: boolean; district_id: string };

/** Level 3: a subcategory folder — its destinations. */
export default async function SubcategoryFolderPage({ params, searchParams }: { params: Promise<{ categoryId: string; subId: string }>; searchParams: Promise<{ q?: string; sort?: string; district?: string; error?: string }> }) {
  await requireRole("admin");
  const { categoryId, subId } = await params;
  const { q, sort, district, error } = await searchParams;
  const [category, sub] = await Promise.all([adminDb.get<Category>("categories", categoryId), adminDb.get<Subcategory>("subcategories", subId)]);
  if (!category || !sub || sub.category_id !== categoryId) notFound();
  const [dests, districts] = await Promise.all([
    adminDb.list<D>("destinations", { where: [["subcategory_id", "==", subId]], select: ["name", "slug", "status", "featured", "district_id"] }),
    adminDb.list<{ name: string }>("districts", { select: ["name"] }),
  ]);
  districts.sort((a, b) => a.name.localeCompare(b.name));
  const districtName = new Map(districts.map((d) => [d.id, d.name]));
  const rows = dests
    .filter((d) => (!district || d.district_id === district) && matchesQuery(q, d.name, d.slug))
    .sort(sort === "status" ? (a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name) : (a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <Breadcrumbs trail={[{ label: "Content", href: "/admin/folders" }, { label: category.name, href: `/admin/folders/${categoryId}` }, { label: sub.name }]} />
      <PageTitle
        title={sub.name}
        subtitle={`${dests.length} destinations in ${category.name} › ${sub.name}`}
        action={<Link href={`/admin/destinations/new?category=${categoryId}&subcategory=${subId}`} className={primaryBtn}>＋ Add Destination</Link>}
      />
      <ErrorBanner message={error} />
      <Toolbar
        q={q}
        sort={sort}
        placeholder="Search destinations…"
        sorts={[["name", "Name"], ["status", "Status"]]}
        extra={
          <select name="district" defaultValue={district ?? ""} aria-label="Filter by district" className={inputClass}>
            <option value="">All districts</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        }
      />
      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead><tr><th className={thClass}>Name</th><th className={thClass}>District</th><th className={thClass}>Status</th><th className={thClass}></th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={4} className={`${tdClass} py-10 text-center text-white/40`}>{dests.length ? "No destination matches this filter." : "This folder is empty. Use ＋ Add destination."}</td></tr>}
            {rows.map((d) => (
              <tr key={d.id} className="hover:bg-white/5">
                <td className={tdClass}><span className="font-medium text-white">{d.name}</span>{d.featured && <> <Badge tone="sand">Featured</Badge></>}</td>
                <td className={tdClass}>{districtName.get(d.district_id) ?? "—"}</td>
                <td className={tdClass}><Badge tone={d.status === "published" ? "green" : "neutral"}>{d.status}</Badge></td>
                <td className={tdClass}><Link className={actionBtn} href={`/admin/destinations/${d.id}`}>Edit</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
}
