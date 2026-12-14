import { inputClass } from "@/components/admin/ui";
import ImageUploader from "@/components/admin/ImageUploader";
import type { Category, Destination, District, Subcategory } from "@/types/entities";

interface DestinationFormProps {
  action: (formData: FormData) => Promise<void>;
  districts: Pick<District, "id" | "name">[];
  categories: Pick<Category, "id" | "name">[];
  subcategories: Pick<Subcategory, "id" | "name" | "category_id">[];
  destination?: Destination;
  /** Pre-selected taxonomy when opened from a folder ("+ Add destination"). */
  preset?: { category_id?: string; subcategory_id?: string };
  error?: string;
}

const field = "flex flex-col gap-1";
const label = "text-xs font-medium uppercase tracking-wide text-white/50";

/** Shared create/edit destination form — posts to a role-validated action. */
export default function DestinationForm({
  action,
  districts,
  categories,
  subcategories,
  destination: d,
  preset,
  error,
}: DestinationFormProps) {
  return (
    <form action={action} className="space-y-6">
      {preset?.category_id && <input type="hidden" name="return_to" value={`/admin/folders/${preset.category_id}${preset.subcategory_id ? `/${preset.subcategory_id}` : ""}`} />}
      {error && (
        <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
          {error}
        </p>
      )}
      {d && <input type="hidden" name="id" value={d.id} />}

      <div className={field}>
        <label className={label} htmlFor="content_type">Content type *</label>
        <select id="content_type" name="content_type" required defaultValue={d?.content_type ?? "destination"} className={inputClass}>
          <option value="destination">Tourist destination (Overview + Hotels + Restaurants)</option>
          <option value="food">Food dish (Overview only)</option>
        </select>
        <p className="text-xs text-white/40">Decides the page layout. Food pages never show Hotels or Restaurants tabs.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className={field}>
          <label className={label} htmlFor="name">Name *</label>
          <input id="name" name="name" required defaultValue={d?.name} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="slug">Slug *</label>
          <input id="slug" name="slug" required defaultValue={d?.slug} placeholder="munnar-tea-gardens" className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="district_id">District *</label>
          <select id="district_id" name="district_id" required defaultValue={d?.district_id ?? ""} className={inputClass}>
            <option value="" disabled>Select district</option>
            {districts.map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        </div>
        <div className={field}>
          <label className={label} htmlFor="category_id">Category *</label>
          <select id="category_id" name="category_id" required defaultValue={d?.category_id ?? preset?.category_id ?? ""} className={inputClass}>
            <option value="" disabled>Select category</option>
            {categories.map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        </div>
        <div className={field}>
          <label className={label} htmlFor="subcategory_id">Subcategory</label>
          <select id="subcategory_id" name="subcategory_id" defaultValue={d?.subcategory_id ?? preset?.subcategory_id ?? ""} className={inputClass}>
            <option value="">None</option>
            {subcategories.map((x) => (
              <option key={x.id} value={x.id}>{x.name}</option>
            ))}
          </select>
        </div>
        <div className={field}>
          <label className={label} htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={d?.status ?? "draft"} className={inputClass}>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <ImageUploader name="cover_image" folder="destinations" label="Cover image (hero)" defaultValue={d?.cover_image} />
        <ImageUploader name="thumbnail" folder="destinations" label="Thumbnail (cards)" defaultValue={d?.thumbnail} maxEdge={640} />
      </div>

      <div className={field}>
        <label className={label} htmlFor="short_description">Short description</label>
        <input id="short_description" name="short_description" defaultValue={d?.short_description ?? ""} className={inputClass} />
      </div>
      <div className={field}>
        <label className={label} htmlFor="description">Description</label>
        <textarea id="description" name="description" rows={4} defaultValue={d?.description ?? ""} className={inputClass} />
      </div>
      <div className={field}>
        <label className={label} htmlFor="history">History</label>
        <textarea id="history" name="history" rows={3} defaultValue={d?.history ?? ""} className={inputClass} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className={field}>
          <label className={label} htmlFor="latitude">Latitude</label>
          <input id="latitude" name="latitude" type="number" step="any" defaultValue={d?.latitude ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="longitude">Longitude</label>
          <input id="longitude" name="longitude" type="number" step="any" defaultValue={d?.longitude ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="google_maps">Google Maps link</label>
          <input id="google_maps" name="google_maps" defaultValue={d?.google_maps ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="opening_hours">Opening hours</label>
          <input id="opening_hours" name="opening_hours" defaultValue={d?.opening_hours ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="entry_fee_type">Entry fee</label>
          <select id="entry_fee_type" name="entry_fee_type" defaultValue={d?.entry_fee_type ?? "unconfirmed"} className={inputClass}>
            <option value="unconfirmed">Not confirmed</option>
            <option value="free">Free</option>
            <option value="paid">Paid (enter amount)</option>
          </select>
        </div>
        <div className={field}>
          <label className={label} htmlFor="entry_fee_amount">Fee amount (if paid)</label>
          <input id="entry_fee_amount" name="entry_fee_amount" placeholder="₹50 adults, ₹20 children" defaultValue={d?.entry_fee_amount ?? (d?.entry_fee_type === "paid" ? d?.entry_fee ?? "" : "")} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="parking">Parking</label>
          <input id="parking" name="parking" defaultValue={d?.parking ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="best_time">Best time</label>
          <input id="best_time" name="best_time" defaultValue={d?.best_time ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="nearest_airport">Nearest airport</label>
          <input id="nearest_airport" name="nearest_airport" defaultValue={d?.nearest_airport ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="nearest_railway">Nearest railway</label>
          <input id="nearest_railway" name="nearest_railway" defaultValue={d?.nearest_railway ?? ""} className={inputClass} />
        </div>
      </div>

      <div className={field}>
        <label className={label} htmlFor="address">Address</label>
        <input id="address" name="address" defaultValue={d?.address ?? ""} className={inputClass} />
      </div>
      <div className={field}>
        <label className={label} htmlFor="things_to_do">Things to do (one per line — destinations only)</label>
        <textarea id="things_to_do" name="things_to_do" rows={3} defaultValue={d?.things_to_do?.join("\n") ?? ""} placeholder={"Boating\nTrekking"} className={inputClass} />
      </div>
      <fieldset className="space-y-4 rounded-xl border border-white/10 p-4">
        <legend className="px-2 text-xs font-medium uppercase tracking-wide text-white/50">Food dishes only</legend>
        <div className={field}>
          <label className={label} htmlFor="origin">Origin</label>
          <input id="origin" name="origin" defaultValue={d?.origin ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="ingredients">Ingredients (one per line)</label>
          <textarea id="ingredients" name="ingredients" rows={3} defaultValue={d?.ingredients?.join("\n") ?? ""} className={inputClass} />
        </div>
        <div className={field}>
          <label className={label} htmlFor="preparation">Preparation / food experience</label>
          <textarea id="preparation" name="preparation" rows={3} defaultValue={d?.preparation ?? ""} className={inputClass} />
        </div>
      </fieldset>
      <div className={field}>
        <label className={label} htmlFor="tags">Tags (comma separated)</label>
        <input id="tags" name="tags" defaultValue={d?.tags?.join(", ") ?? ""} className={inputClass} />
      </div>
      <div className={field}>
        <label className={label} htmlFor="tips">Traveller tips (one per line)</label>
        <textarea id="tips" name="tips" rows={3} defaultValue={d?.tips?.join("\n") ?? ""} className={inputClass} />
      </div>

      <div className="flex gap-6 text-sm text-white/80">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="featured" defaultChecked={d?.featured} className="accent-spice" />
          Featured
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="verified" defaultChecked={d?.verified} className="accent-spice" />
          Verified
        </label>
      </div>

      <button
        type="submit"
        className="rounded-xl bg-spice px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-spice-dark"
      >
        {d ? "Save changes" : "Create destination"}
      </button>
    </form>
  );
}
