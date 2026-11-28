import { requireRole } from "@/lib/auth";
import { adminLookups } from "@/lib/admin/lookups";
import { GlassCard, PageTitle } from "@/components/admin/ui";
import DestinationForm from "@/components/admin/DestinationForm";
import { createDestinationAction } from "../../actions";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function NewDestinationPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { error } = await searchParams;

  const { districts, categories, subcategories } = await adminLookups();

  return (
    <div className="max-w-4xl">
      <PageTitle title="New Destination" />
      <GlassCard>
        <DestinationForm
          action={createDestinationAction}
          districts={districts}
          categories={categories}
          subcategories={subcategories}
          error={error}
        />
      </GlassCard>
    </div>
  );
}
