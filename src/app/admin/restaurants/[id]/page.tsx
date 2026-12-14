import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { adminLookups } from "@/lib/admin/lookups";
import { GlassCard, PageTitle } from "@/components/admin/ui";
import BusinessForm from "@/components/admin/BusinessForm";
import type { Restaurant } from "@/types/entities";

export const dynamic = "force-dynamic";

export default async function EditRestaurantPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  await requireRole("admin");
  const { id } = await params;
  const { error } = await searchParams;
  const [item, { districts }] = await Promise.all([adminDb.get<Restaurant>("restaurants", id), adminLookups()]);
  if (!item) notFound();
  return (
    <div className="max-w-4xl">
      <PageTitle title={`Edit: ${item.name}`} />
      <GlassCard><BusinessForm kind="restaurant" item={item} districts={districts} error={error} /></GlassCard>
    </div>
  );
}
