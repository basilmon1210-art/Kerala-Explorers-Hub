import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import ImageUploader from "@/components/admin/ImageUploader";
import {
  ErrorBanner, Field, GlassCard, PageTitle, actionBtn, dangerBtn, inputClass, primaryBtn, tableClass, tdClass, thClass,
} from "@/components/admin/ui";
import { deleteSubcategoryAction, saveSubcategoryAction } from "../content-actions";
import type { Category, Subcategory } from "@/types/entities";

export const dynamic = "force-dynamic";

function SubForm({ s, categories }: { s?: Subcategory; categories: Pick<Category, "id" | "name">[] }) {
  return (
    <form action={saveSubcategoryAction} className="grid gap-3 md:grid-cols-2">
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Name" name="name" defaultValue={s?.name} required />
      <Field label="Slug" name="slug" defaultValue={s?.slug} placeholder="auto from name" />
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-white/50">Parent category *</span>
        <select name="category_id" required defaultValue={s?.category_id ?? ""} className={inputClass}>
          <option value="" disabled>Select category</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <Field label="Display order" name="display_order" type="number" defaultValue={s?.display_order ?? 0} />
      <div className="md:col-span-2"><Field label="Description" name="description" defaultValue={s?.description} textarea /></div>
      <ImageUploader name="image" folder="subcategories" label="Image" defaultValue={s?.image} />
      <div className="md:col-span-2"><button type="submit" className={primaryBtn}>{s ? "Save subcategory" : "Create subcategory"}</button></div>
    </form>
  );
}

export default async function AdminSubcategoriesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("admin");
  const { error } = await searchParams;
  const [subs, categories] = await Promise.all([
    adminDb.list<Subcategory>("subcategories"),
    adminDb.list<Category>("categories", { select: ["name", "display_order"] }),
  ]);
  categories.sort((a, b) => a.name.localeCompare(b.name));
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  subs.sort((a, b) => (catName.get(a.category_id) ?? "").localeCompare(catName.get(b.category_id) ?? "") || a.display_order - b.display_order);

  return (
    <div>
      <PageTitle title="Subcategories" subtitle={`${subs.length} subcategories`} />
      <ErrorBanner message={error} />
      <GlassCard className="mb-6">
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-white">＋ New subcategory</summary>
          <div className="mt-4"><SubForm categories={categories} /></div>
        </details>
      </GlassCard>
      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Name</th>
              <th className={thClass}>Category</th>
              <th className={thClass}>Slug</th>
              <th className={thClass}>Order</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {subs.length === 0 && <tr><td colSpan={5} className={`${tdClass} py-8 text-center text-white/40`}>No subcategories yet.</td></tr>}
            {subs.map((s) => (
              <tr key={s.id} className="align-top hover:bg-white/5">
                <td className={tdClass}><span className="font-medium text-white">{s.name}</span></td>
                <td className={tdClass}>{catName.get(s.category_id) ?? "—"}</td>
                <td className={tdClass}>{s.slug}</td>
                <td className={tdClass}>{s.display_order}</td>
                <td className={tdClass}>
                  <details>
                    <summary className={`${actionBtn} inline-block cursor-pointer`}>Edit</summary>
                    <div className="mt-3 w-[min(40rem,80vw)]">
                      <SubForm s={s} categories={categories} />
                      <form action={deleteSubcategoryAction} className="mt-3">
                        <input type="hidden" name="id" value={s.id} />
                        <button type="submit" className={dangerBtn}>Delete subcategory</button>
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
