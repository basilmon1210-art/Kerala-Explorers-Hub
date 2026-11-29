import DestinationGallery from "@/components/destinations/DestinationGallery";
import type { DestinationGalleryItem, DestinationWithRelations } from "@/types/entities";

const h2 = "font-display text-xl font-bold text-kerala-green";

/**
 * Overview for an individual food dish. Deliberately has NO Hotels or
 * Restaurants content and no entry-fee / opening-hours blocks: those only
 * make sense for a place you can visit.
 */
export default function FoodOverview({
  dest,
  gallery,
}: {
  dest: DestinationWithRelations;
  gallery: DestinationGalleryItem[];
}) {
  const ingredients = (dest.ingredients ?? []).filter(Boolean);
  const intro = dest.description ?? dest.short_description;
  return (
    <div className="space-y-10">
      <section aria-labelledby="about-dish">
        <h2 id="about-dish" className={h2}>About {dest.name}</h2>
        {intro && <p className="mt-3 text-lg leading-relaxed text-ink">{intro}</p>}
      </section>

      <DestinationGallery images={gallery} destinationName={dest.name} />

      {(dest.origin || dest.history) && (
        <section aria-labelledby="origin-dish">
          <h2 id="origin-dish" className={h2}>Origin &amp; History</h2>
          {dest.origin && <p className="mt-3 leading-relaxed text-ink">{dest.origin}</p>}
          {dest.history && <p className="mt-3 leading-relaxed text-ink-soft">{dest.history}</p>}
        </section>
      )}

      {ingredients.length > 0 && (
        <section aria-labelledby="ingredients-dish">
          <h2 id="ingredients-dish" className={h2}>Ingredients</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {ingredients.map((i) => (
              <li key={i} className="rounded-full bg-sand-light px-3 py-1 text-sm text-kerala-green">{i}</li>
            ))}
          </ul>
        </section>
      )}

      {dest.preparation && (
        <section aria-labelledby="prep-dish">
          <h2 id="prep-dish" className={h2}>Preparation &amp; Food Experience</h2>
          <p className="mt-3 leading-relaxed text-ink-soft">{dest.preparation}</p>
        </section>
      )}

      {dest.tags && dest.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {dest.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-sand-light px-3 py-1 text-xs font-medium text-kerala-green">#{tag}</span>
          ))}
        </div>
      )}
    </div>
  );
}
