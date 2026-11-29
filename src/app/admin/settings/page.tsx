import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { GlassCard, PageTitle, inputClass } from "@/components/admin/ui";
import { updateSettingsAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  await requireRole("admin");
  // Created on first save if it does not exist yet.
  const settings = (await adminDb.get<Record<string, any>>("platformSettings", "main")) ?? { id: "main" };

  return (
    <div className="max-w-2xl">
      <PageTitle title="Settings" subtitle="Site-wide configuration" />
      <GlassCard>
        <form action={updateSettingsAction} className="space-y-5">
          <input type="hidden" name="id" value={settings.id} />
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium uppercase tracking-wide text-white/50" htmlFor="website_name">
              Website name
            </label>
            <input id="website_name" name="website_name" defaultValue={settings.website_name ?? ""} className={inputClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium uppercase tracking-wide text-white/50" htmlFor="contact_email">
              Contact email
            </label>
            <input id="contact_email" name="contact_email" type="email" defaultValue={settings.contact_email ?? ""} className={inputClass} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium uppercase tracking-wide text-white/50" htmlFor="contact_phone">
              Contact phone
            </label>
            <input id="contact_phone" name="contact_phone" defaultValue={settings.contact_phone ?? ""} className={inputClass} />
          </div>
          <label className="flex items-center gap-2 text-sm text-white/80">
            <input type="checkbox" name="maintenance_mode" defaultChecked={settings.maintenance_mode} className="accent-spice" />
            Maintenance mode
          </label>
          <button
            type="submit"
            className="rounded-xl bg-spice px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-spice-dark"
          >
            Save settings
          </button>
        </form>
      </GlassCard>
    </div>
  );
}
