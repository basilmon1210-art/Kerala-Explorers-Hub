import { requireRole } from "@/lib/auth";
import { adminLookups } from "@/lib/admin/lookups";
import { GlassCard, PageTitle } from "@/components/admin/ui";
import BusinessForm from "@/components/admin/BusinessForm";

export const dynamic = "force-dynamic";

export default async function NewRestaurantPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("admin");
  const { error } = await searchParams;
  const { districts } = await adminLookups();
  return (
    <div className="max-w-4xl">
      <PageTitle title="New Restaurant" />
      <GlassCard><BusinessForm kind="restaurant" districts={districts} error={error} /></GlassCard>
    </div>
  );
}
