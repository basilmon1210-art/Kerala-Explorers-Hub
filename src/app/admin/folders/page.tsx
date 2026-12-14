import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { ConfirmDelete } from "@/components/admin/FolderActions";
import { AddTile, Breadcrumbs, FolderCard, Toolbar } from "@/components/admin/Folders";
import { CategoryForm } from "@/components/admin/TaxonomyForms";
import { ErrorBanner, PageTitle, actionBtn } from "@/components/admin/ui";
import { deleteCategoryAction } from "../content-actions";
import { countBy, matchesQuery, sortFolders } from "@/lib/admin/folders";
import type { Category } from "@/types/entities";

export const dynamic = "force-dynamic";

/** Level 1: categories as folders. Districts are a filter inside each folder, because a category spans many districts. */
export default async function FoldersPage({ searchParams }: { searchParams: Promise<{ q?: string; sort?: string; error?: string }> }) {
  await requireRole("admin");
  const { q, sort, error } = await searchParams;
  const [categories, subs, dests] = await Promise.all([
    adminDb.list<Category>("categories"),
    adminDb.list<{ category_id: string }>("subcategories", { select: ["category_id"] }),
    adminDb.list<{ category_id: string }>("destinations", { select: ["category_id"] }),
  ]);
  const subCount = countBy(subs, (s) => s.category_id);
  const destCount = countBy(dests, (d) => d.category_id);
  const shown = sortFolders(categories.filter((c) => matchesQuery(q, c.name, c.description, c.slug)), sort, (c) => destCount.get(c.id) ?? 0);

  return (
    <div>
      <Breadcrumbs trail={[{ label: "Content" }]} />
      <PageTitle title="Content folders" subtitle={`${categories.length} categories · ${subs.length} subcategories · ${dests.length} destinations. Open a folder to see what is inside.`} />
      <ErrorBanner message={error} />
      <Toolbar q={q} sort={sort} placeholder="Search categories…" sorts={[["order", "Display order"], ["name", "Name"], ["size", "Most destinations"]]} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AddTile label="Add Category">
          <CategoryForm returnTo="/admin/folders" />
        </AddTile>
        {shown.map((c) => (
          <div key={c.id}>
            <FolderCard
              href={`/admin/folders/${c.id}`}
              icon={c.icon}
              image={c.image}
              title={c.name}
              description={c.description}
              muted={!c.is_active}
              chips={[`${subCount.get(c.id) ?? 0} subcategories`, `${destCount.get(c.id) ?? 0} destinations`, ...(c.is_active ? [] : ["inactive"])]}
            >
              <div className="flex flex-wrap items-center gap-2">
                <details className="w-full">
                  <summary className={`${actionBtn} inline-block cursor-pointer`}>Edit</summary>
                  <div className="mt-3"><CategoryForm c={c} returnTo="/admin/folders" /></div>
                </details>
                <details className="relative">
                  <summary aria-label={`More options for ${c.name}`} className={`${actionBtn} inline-block cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>⋯</summary>
                  <div className="absolute left-0 z-10 mt-1 w-56 rounded-xl border border-white/10 bg-[#2d2d2d] p-2 shadow-xl">
                    <form action={deleteCategoryAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="return_to" value="/admin/folders" />
                      <ConfirmDelete message={`Delete the category “${c.name}”? This only works when it is empty.`}>Delete category</ConfirmDelete>
                    </form>
                  </div>
                </details>
              </div>
            </FolderCard>
          </div>
        ))}
      </div>
      {shown.length === 0 && categories.length > 0 && <p className="mt-6 text-sm text-white/50">No category matches “{q}”.</p>}
      {categories.length === 0 && <p className="mt-6 text-sm text-white/50">No categories yet. Use the ＋ tile to create the first one.</p>}
    </div>
  );
}
