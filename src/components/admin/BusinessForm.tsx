import { Field, ErrorBanner, inputClass, primaryBtn } from "@/components/admin/ui";
import ImageUploader from "@/components/admin/ImageUploader";
import { saveHotelAction, saveRestaurantAction } from "@/app/admin/content-actions";
import type { Hotel, Restaurant } from "@/types/entities";

const label = "text-xs font-medium uppercase tracking-wide text-white/50";

/** Shared create/edit form for hotels and restaurants. Coordinates drive the 5 km "nearby" search. */
export default function BusinessForm({
  kind,
  item,
  districts,
  error,
}: {
  kind: "hotel" | "restaurant";
  item?: Hotel | Restaurant;
  districts: { id: string; name: string }[];
  error?: string;
}) {
  const h = item as Hotel | undefined;
  const r = item as Restaurant | undefined;
  return (
    <form action={kind === "hotel" ? saveHotelAction : saveRestaurantAction} className="space-y-5">
      <ErrorBanner message={error} />
      {item && <input type="hidden" name="id" value={item.id} />}

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Name" name="name" defaultValue={item?.name} required />
        <Field label="Slug" name="slug" defaultValue={item?.slug} placeholder="auto from name" />
        {kind === "hotel" ? (
          <label className="flex flex-col gap-1">
            <span className={label}>Property type *</span>
            <select name="property_type" defaultValue={h?.property_type ?? "hotel"} className={inputClass}>
              <option value="hotel">Hotel</option>
              <option value="resort">Resort</option>
              <option value="homestay">Homestay</option>
              <option value="guesthouse">Guesthouse</option>
              <option value="other">Other accommodation</option>
            </select>
          </label>
        ) : (
          <label className="flex flex-col gap-1">
            <span className={label}>Restaurant type *</span>
            <select name="restaurant_type" defaultValue={r?.restaurant_type ?? "restaurant"} className={inputClass}>
              <option value="restaurant">Restaurant</option>
              <option value="cafe">Café</option>
              <option value="local">Local food establishment</option>
              <option value="other">Other</option>
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1">
          <span className={label}>District (info only)</span>
          <select name="district_id" defaultValue={item?.district_id ?? ""} className={inputClass}>
            <option value="">—</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      </div>

      <Field label="Description" name="description" defaultValue={item?.description} textarea />
      <Field label="Address" name="address" defaultValue={item?.address} />

      <fieldset className="rounded-xl border border-white/10 p-4">
        <legend className="px-2 text-xs font-medium uppercase tracking-wide text-white/50">Coordinates (required to appear near a destination)</legend>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Latitude" name="latitude" type="number" step="any" defaultValue={item?.latitude} placeholder="e.g. 10.0889" />
          <Field label="Longitude" name="longitude" type="number" step="any" defaultValue={item?.longitude} placeholder="e.g. 77.0595" />
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <ImageUploader name="image" folder={kind === "hotel" ? "hotels" : "restaurants"} label="Main photograph" defaultValue={item?.image} />
        <Field label="More photo URLs (https, one per line)" name="images" defaultValue={item?.images?.join("\n")} textarea />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Rating (0–5, verified only)" name="rating" type="number" step="0.1" defaultValue={item?.rating} />
        <Field label="Review count" name="review_count" type="number" defaultValue={item?.review_count} />
        {kind === "hotel" ? (
          <Field label="Price / night (₹, verified only)" name="price_per_night" type="number" defaultValue={h?.price_per_night} />
        ) : (
          <Field label="Price range" name="price_range" defaultValue={r?.price_range} placeholder="₹300–600 for two" />
        )}
      </div>

      {kind === "restaurant" && (
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Cuisines (comma separated)" name="cuisines" defaultValue={r?.cuisines?.join(", ")} />
          <Field label="Opening hours" name="opening_hours" defaultValue={r?.opening_hours} placeholder="11:00–23:00 daily" />
        </div>
      )}

      <Field label="Facilities (comma separated)" name="facilities" defaultValue={item?.facilities?.join(", ")} placeholder="Wi-Fi, Parking, Air conditioning" />

      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Phone" name="phone" defaultValue={item?.phone} />
        <Field label="Email" name="email" type="email" defaultValue={item?.email} />
        <Field label="Website" name="website" defaultValue={item?.website} placeholder="https://" />
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <label className="flex flex-col gap-1">
          <span className={label}>Approval status</span>
          <select name="approval_status" defaultValue={item?.approval_status ?? "pending"} className={inputClass}>
            <option value="pending">Pending (hidden)</option>
            <option value="approved">Approved (public)</option>
            <option value="rejected">Rejected (hidden)</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-white/80">
          <input type="checkbox" name="verified" defaultChecked={item?.verified} className="accent-spice" />
          Details verified by us
        </label>
      </div>

      <button type="submit" className={primaryBtn}>{item ? "Save changes" : `Create ${kind}`}</button>
    </form>
  );
}
