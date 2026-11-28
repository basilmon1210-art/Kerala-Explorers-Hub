import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminDb } from "@/lib/firebase/firestore";
import { adminLookups } from "@/lib/admin/lookups";
import ImageUploader from "@/components/admin/ImageUploader";
import { addGalleryImageAction, deleteGalleryImageAction } from "../../content-actions";
import { GlassCard, PageTitle } from "@/components/admin/ui";
import DestinationForm from "@/components/admin/DestinationForm";
import { updateDestinationAction } from "../../actions";
import type { Destination, DestinationGalleryItem } from "@/types/entities";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}

export default async function EditDestinationPage({ params, searchParams }: PageProps) {
  await requireRole("admin");
  const { id } = await params;
  const { error } = await searchParams;

  const [destination, { districts, categories, subcategories }, gallery] = await Promise.all([
    adminDb.get<Destination>("destinations", id),
    adminLookups(),
    adminDb.list<DestinationGalleryItem>("destinationGallery", { where: [["destination_id", "==", id]] }),
  ]);

  if (!destination) notFound();

  return (
    <div className="max-w-4xl">
      <PageTitle title={`Edit: ${destination.name}`} />
      <GlassCard>
        <DestinationForm
          action={updateDestinationAction}
          districts={districts}
          categories={categories}
          subcategories={subcategories}
          destination={destination}
          error={error}
        />
      </GlassCard>

      <GlassCard className="mt-6">
        <h2 className="font-display text-lg font-semibold">Photo gallery</h2>
        <p className="mt-1 text-xs text-white/50">Shown on the destination page. Cover and thumbnail images are set in the form above.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {gallery.length === 0 && <p className="col-span-full text-sm text-white/40">No gallery photos yet.</p>}
          {gallery.map((g) => (
            <figure key={g.id} className="overflow-hidden rounded-lg border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.image_url} alt={g.caption ?? ""} className="h-28 w-full object-cover" />
              <figcaption className="flex items-center justify-between gap-2 p-2 text-xs text-white/60">
                <span className="truncate">{g.caption ?? "—"}</span>
                <form action={deleteGalleryImageAction}>
                  <input type="hidden" name="id" value={g.id} />
                  <input type="hidden" name="destination_id" value={id} />
                  <button type="submit" className="text-red-300 hover:underline">Delete</button>
                </form>
              </figcaption>
            </figure>
          ))}
        </div>
        <form action={addGalleryImageAction} className="mt-5 space-y-3 border-t border-white/10 pt-4">
          <input type="hidden" name="destination_id" value={id} />
          <ImageUploader name="image_url" folder="gallery" label="Add photo" />
          <input name="caption" placeholder="Caption (optional)" className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white" />
          <button type="submit" className="rounded-xl bg-spice px-4 py-2 text-sm font-semibold text-white hover:bg-spice-dark">Add to gallery</button>
        </form>
      </GlassCard>
    </div>
  );
}
