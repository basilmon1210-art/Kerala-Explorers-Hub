import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { ConfirmDelete } from "@/components/admin/FolderActions";
import { AddTile, Breadcrumbs, FolderCard, Toolbar } from "@/components/admin/Folders";
import { SubcategoryForm } from "@/components/admin/TaxonomyForms";
import { Badge, ErrorBanner, GlassCard, PageTitle, actionBtn, inputClass, primaryBtn, tableClass, tdClass, thClass } from "@/components/admin/ui";
import { deleteSubcategoryAction } from "../../content-actions";
import { countBy, matchesQuery, sortFolders } from "@/lib/admin/folders";
import type { Category, Subcategory } from "@/types/entities";

export const dynamic = "force-dynamic";

type D = { name: string; slug: string; status: string; featured: boolean; district_id: string; subcategory_id: string | null };

/** Level 2: one category opened like a folder — its subcategories, plus destinations filed directly under it. */
export default async function CategoryFolderPage({ params, searchParams }: { params: Promise<{ categoryId: string }>; searchParams: Promise<{ q?: string; sort?: string; district?: string; error?: string }> }) {
  await requireRole("admin");
  const { categoryId } = await params;
  const { q, sort, district, error } = await searchParams;
  const category = await adminDb.get<Category>("categories", categoryId);
  if (!category) notFound();
  const [subs, dests, districts] = await Promise.all([
    adminDb.list<Subcategory>("subcategories", { where: [["category_id", "==", categoryId]] }),
    adminDb.list<D>("destinations", { where: [["category_id", "==", categoryId]], select: ["name", "slug", "status", "featured", "district_id", "subcategory_id"] }),
    adminDb.list<{ name: string }>("districts", { select: ["name"] }),
  ]);
  districts.sort((a, b) => a.name.localeCompare(b.name));
  const districtName = new Map(districts.map((d) => [d.id, d.name]));
  const inDistrict = (d: D) => !district || d.district_id === district;
  const perSub = countBy(dests.filter(inDistrict), (d) => d.subcategory_id);
  const here = `/admin/folders/${categoryId}`;
  const direct = dests.filter((d) => !d.subcategory_id && inDistrict(d) && matchesQuery(q, d.name, d.slug)).sort((a, b) => a.name.localeCompare(b.name));
  const shownSubs = sortFolders(subs.filter((s) => matchesQuery(q, s.name, s.description, s.slug)), sort, (s) => perSub.get(s.id) ?? 0);

  return (
    <div>
      <Breadcrumbs trail={[{ label: "Content", href: "/admin/folders" }, { label: category.name }]} />
      <PageTitle
        title={`${category.icon ?? "📁"} ${category.name}`}
        subtitle={`${subs.length} subcategories · ${dests.length} destinations${category.is_active ? "" : " · inactive"}`}
        action={<Link href={`/admin/destinations/new?category=${categoryId}`} className={primaryBtn}>＋ Add Destination</Link>}
      />
      <ErrorBanner message={error} />
      <Toolbar
        q={q}
        sort={sort}
        placeholder="Search in this folder…"
        sorts={[["order", "Display order"], ["name", "Name"], ["size", "Most destinations"]]}
        extra={
          <select name="district" defaultValue={district ?? ""} aria-label="Filter by district" className={inputClass}>
            <option value="">All districts</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        }
      />

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-white/50">Subcategories</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AddTile label="Add Subcategory">
          <SubcategoryForm parentId={categoryId} returnTo={here} />
        </AddTile>
        {shownSubs.map((s) => (
          <FolderCard key={s.id} href={`${here}/${s.id}`} image={s.image} title={s.name} description={s.description} chips={[`${perSub.get(s.id) ?? 0} destinations`]}>
            <div className="flex flex-wrap items-center gap-2">
              <details className="w-full">
                <summary className={`${actionBtn} inline-block cursor-pointer`}>Edit</summary>
                <div className="mt-3"><SubcategoryForm s={s} parentId={categoryId} returnTo={here} /></div>
              </details>
              <form action={deleteSubcategoryAction}>
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="return_to" value={here} />
                <ConfirmDelete message={`Delete the subcategory “${s.name}”? This only works when it is empty.`}>Delete</ConfirmDelete>
              </form>
            </div>
          </FolderCard>
        ))}
      </div>
      {subs.length === 0 && <p className="mt-3 text-sm text-white/50">No subcategories yet. Use ＋ to add one, or file destinations directly in this category.</p>}

      <h2 className="mb-3 mt-10 text-sm font-semibold uppercase tracking-wide text-white/50">Destinations directly in “{category.name}”</h2>
      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead><tr><th className={thClass}>Name</th><th className={thClass}>District</th><th className={thClass}>Status</th><th className={thClass}></th></tr></thead>
          <tbody>
            {direct.length === 0 && <tr><td colSpan={4} className={`${tdClass} py-8 text-center text-white/40`}>Nothing filed directly here{district || q ? " for this filter" : ""}.</td></tr>}
            {direct.map((d) => (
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
