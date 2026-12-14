import ImageUploader from "@/components/admin/ImageUploader";
import { Field, inputClass, primaryBtn } from "@/components/admin/ui";
import { saveCategoryAction, saveSubcategoryAction } from "@/app/admin/content-actions";
import type { Category, Subcategory } from "@/types/entities";

/** Create/edit forms for the folder UI. They post to the same server actions as the classic pages (role re-checked there). */
export function CategoryForm({ c, returnTo }: { c?: Category; returnTo: string }) {
  return (
    <form action={saveCategoryAction} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="return_to" value={returnTo} />
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Category name" name="name" defaultValue={c?.name} required />
      <Field label="Slug" name="slug" defaultValue={c?.slug} placeholder="auto from name" help="Lowercase letters, numbers and hyphens" />
      <Field label="Icon (emoji)" name="icon" defaultValue={c?.icon} />
      <Field label="Display order" name="display_order" type="number" defaultValue={c?.display_order ?? 0} />
      <div className="md:col-span-2"><Field label="Description" name="description" defaultValue={c?.description} textarea /></div>
      <ImageUploader name="image" folder="categories" label="Cover image" defaultValue={c?.image} />
      <label className="flex items-center gap-2 self-end text-sm text-white/80">
        <input type="checkbox" name="is_active" defaultChecked={c ? c.is_active : true} className="accent-spice" /> Active (visible on the site)
      </label>
      <div className="md:col-span-2"><button type="submit" className={primaryBtn}>{c ? "Save category" : "Create category"}</button></div>
    </form>
  );
}

/** `parentId` fixes the parent (creating inside an open category folder); otherwise the parent can be chosen. */
export function SubcategoryForm({ s, parentId, categories, returnTo }: { s?: Subcategory; parentId?: string; categories?: Pick<Category, "id" | "name">[]; returnTo: string }) {
  return (
    <form action={saveSubcategoryAction} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="return_to" value={returnTo} />
      {s && <input type="hidden" name="id" value={s.id} />}
      {parentId ? (
        <input type="hidden" name="category_id" value={parentId} />
      ) : (
        <label className="flex flex-col gap-1 md:col-span-2">
          <span className="text-xs font-medium uppercase tracking-wide text-white/50">Parent category *</span>
          <select name="category_id" required defaultValue={s?.category_id ?? ""} className={inputClass}>
            <option value="" disabled>Select category</option>
            {(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <Field label="Subcategory name" name="name" defaultValue={s?.name} required />
      <Field label="Slug" name="slug" defaultValue={s?.slug} placeholder="auto from name" />
      <Field label="Display order" name="display_order" type="number" defaultValue={s?.display_order ?? 0} />
      <div className="md:col-span-2"><Field label="Description" name="description" defaultValue={s?.description} textarea /></div>
      <ImageUploader name="image" folder="subcategories" label="Image" defaultValue={s?.image} />
      <div className="md:col-span-2"><button type="submit" className={primaryBtn}>{s ? "Save subcategory" : "Create subcategory"}</button></div>
    </form>
  );
}
