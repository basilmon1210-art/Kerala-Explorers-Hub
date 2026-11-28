import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import ImageUploader from "@/components/admin/ImageUploader";
import {
  Badge, ErrorBanner, Field, GlassCard, PageTitle, actionBtn, dangerBtn, primaryBtn, tableClass, tdClass, thClass,
} from "@/components/admin/ui";
import { deleteCategoryAction, saveCategoryAction } from "../content-actions";
import type { Category } from "@/types/entities";

export const dynamic = "force-dynamic";

function CategoryForm({ c }: { c?: Category }) {
  return (
    <form action={saveCategoryAction} className="grid gap-3 md:grid-cols-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Name" name="name" defaultValue={c?.name} required />
      <Field label="Slug" name="slug" defaultValue={c?.slug} placeholder="auto from name" />
      <Field label="Icon (emoji)" name="icon" defaultValue={c?.icon} />
      <Field label="Display order" name="display_order" type="number" defaultValue={c?.display_order ?? 0} />
      <div className="md:col-span-2"><Field label="Description" name="description" defaultValue={c?.description} textarea /></div>
      <ImageUploader name="image" folder="categories" label="Category image" defaultValue={c?.image} />
      <label className="flex items-center gap-2 self-end text-sm text-white/80">
        <input type="checkbox" name="is_active" defaultChecked={c ? c.is_active : true} className="accent-spice" />
        Active (visible on the site)
      </label>
      <div className="md:col-span-2"><button type="submit" className={primaryBtn}>{c ? "Save category" : "Create category"}</button></div>
    </form>
  );
}

export default async function AdminCategoriesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("admin");
  const { error } = await searchParams;
  const [categories, subcategories] = await Promise.all([
    adminDb.list<Category>("categories"),
    adminDb.list<{ name: string; category_id: string }>("subcategories", { select: ["name", "category_id"] }),
  ]);
  categories.sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name));
  const subsByCategory = new Map<string, string[]>();
  for (const s of subcategories) subsByCategory.set(s.category_id, [...(subsByCategory.get(s.category_id) ?? []), s.name]);

  return (
    <div>
      <PageTitle title="Categories" subtitle={`${categories.length} categories · ${subcategories.length} subcategories`} />
      <ErrorBanner message={error} />

      <GlassCard className="mb-6">
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-white">＋ New category</summary>
          <div className="mt-4"><CategoryForm /></div>
        </details>
      </GlassCard>

      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Order</th>
              <th className={thClass}>Name</th>
              <th className={thClass}>Slug</th>
              <th className={thClass}>Subcategories</th>
              <th className={thClass}>Active</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id} className="align-top hover:bg-white/5">
                <td className={tdClass}>{c.display_order}</td>
                <td className={tdClass}><span className="font-medium text-white">{c.icon} {c.name}</span></td>
                <td className={tdClass}>{c.slug}</td>
                <td className={`${tdClass} max-w-md`}><span className="text-white/60">{(subsByCategory.get(c.id) ?? []).join(", ") || "—"}</span></td>
                <td className={tdClass}><Badge tone={c.is_active ? "green" : "red"}>{c.is_active ? "Active" : "Disabled"}</Badge></td>
                <td className={tdClass}>
                  <details>
                    <summary className={`${actionBtn} inline-block cursor-pointer`}>Edit</summary>
                    <div className="mt-3 w-[min(40rem,80vw)]">
                      <CategoryForm c={c} />
                      <form action={deleteCategoryAction} className="mt-3">
                        <input type="hidden" name="id" value={c.id} />
                        <button type="submit" className={dangerBtn}>Delete category</button>
                      </form>
                    </div>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
}
