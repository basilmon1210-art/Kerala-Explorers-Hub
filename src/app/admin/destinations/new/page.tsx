import { requireRole } from "@/lib/auth";
import { adminLookups } from "@/lib/admin/lookups";
import { GlassCard, PageTitle } from "@/components/admin/ui";
import DestinationForm from "@/components/admin/DestinationForm";
import { createDestinationAction } from "../../actions";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ error?: string; category?: string; subcategory?: string }>;
}

export default async function NewDestinationPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { error, category, subcategory } = await searchParams;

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
          preset={{ category_id: category, subcategory_id: subcategory }}
          error={error}
        />
      </GlassCard>
    </div>
  );
}
