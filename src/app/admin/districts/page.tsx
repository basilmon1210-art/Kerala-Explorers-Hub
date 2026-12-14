import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import ImageUploader from "@/components/admin/ImageUploader";
import {
  ErrorBanner, Field, GlassCard, PageTitle, actionBtn, dangerBtn, primaryBtn, tableClass, tdClass, thClass,
} from "@/components/admin/ui";
import { deleteDistrictAction, saveDistrictAction } from "../content-actions";
import type { District } from "@/types/entities";

export const dynamic = "force-dynamic";

function DistrictForm({ d }: { d?: District }) {
  return (
    <form action={saveDistrictAction} className="grid gap-3 md:grid-cols-2">
      {d && <input type="hidden" name="id" value={d.id} />}
      <Field label="Name" name="name" defaultValue={d?.name} required />
      <Field label="Slug" name="slug" defaultValue={d?.slug} placeholder="auto from name" />
      <ImageUploader name="hero_image" folder="districts" label="Cover photograph (hero)" defaultValue={d?.hero_image} />
      <ImageUploader name="banner_image" folder="districts" label="Banner image" defaultValue={d?.banner_image} />
      <div className="md:col-span-2"><Field label="Description" name="description" defaultValue={d?.description} textarea /></div>
      <Field label="History" name="history" defaultValue={d?.history} textarea />
      <Field label="Culture" name="culture" defaultValue={d?.culture} textarea />
      <Field label="Best season" name="best_season" defaultValue={d?.best_season} />
      <Field label="Weather" name="weather" defaultValue={d?.weather} />
      <Field label="Population" name="population" defaultValue={d?.population} />
      <Field label="Area" name="area" defaultValue={d?.area} />
      <Field label="Nearest airport" name="nearest_airport" defaultValue={d?.nearest_airport} />
      <Field label="Nearest railway" name="nearest_railway" defaultValue={d?.nearest_railway} />
      <Field label="Latitude" name="latitude" type="number" step="any" defaultValue={d?.latitude} />
      <Field label="Longitude" name="longitude" type="number" step="any" defaultValue={d?.longitude} />
      <div className="md:col-span-2"><button type="submit" className={primaryBtn}>{d ? "Save district" : "Create district"}</button></div>
    </form>
  );
}

export default async function AdminDistrictsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("admin");
  const { error } = await searchParams;
  const [districts, dests] = await Promise.all([
    adminDb.list<District>("districts"),
    adminDb.list<{ district_id: string }>("destinations", { select: ["district_id"] }),
  ]);
  districts.sort((a, b) => a.name.localeCompare(b.name));
  const counts = new Map<string, number>();
  for (const d of dests) counts.set(d.district_id, (counts.get(d.district_id) ?? 0) + 1);

  return (
    <div>
      <PageTitle title="Districts" subtitle={`${districts.length} districts`} />
      <ErrorBanner message={error} />
      <GlassCard className="mb-6">
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-white">＋ New district</summary>
          <div className="mt-4"><DistrictForm /></div>
        </details>
      </GlassCard>
      <GlassCard className="overflow-x-auto p-0">
        <table className={tableClass}>
          <thead>
            <tr>
              <th className={thClass}>Name</th>
              <th className={thClass}>Best Season</th>
              <th className={thClass}>Airport</th>
              <th className={thClass}>Railway</th>
              <th className={thClass}>Destinations</th>
              <th className={thClass}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {districts.map((d) => (
              <tr key={d.id} className="align-top hover:bg-white/5">
                <td className={tdClass}><span className="font-medium text-white">{d.name}</span></td>
                <td className={tdClass}>{d.best_season ?? "—"}</td>
                <td className={tdClass}>{d.nearest_airport ?? "—"}</td>
                <td className={tdClass}>{d.nearest_railway ?? "—"}</td>
                <td className={tdClass}>{counts.get(d.id) ?? 0}</td>
                <td className={tdClass}>
                  <details>
                    <summary className={`${actionBtn} inline-block cursor-pointer`}>Edit</summary>
                    <div className="mt-3 w-[min(44rem,80vw)]">
                      <DistrictForm d={d} />
                      <form action={deleteDistrictAction} className="mt-3">
                        <input type="hidden" name="id" value={d.id} />
                        <button type="submit" className={dangerBtn}>Delete district</button>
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
