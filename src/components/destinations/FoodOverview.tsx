import { recipes } from "@/lib/destinations/recipes";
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
  const recipe = Object.hasOwn(recipes, dest.slug) ? recipes[dest.slug] : undefined;
  const ingredients = dest.ingredients?.length ? dest.ingredients : recipe?.ingredients ?? [];
  const steps = dest.preparation?.trim() ? dest.preparation.split(/\n+/).filter(Boolean) : recipe?.steps ?? [];
  const intro = recipe?.intro ?? dest.description ?? dest.short_description;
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

      {(steps.length > 0 || ingredients.length > 0) && (
        <section className="border-t border-muted-border pt-8">
          <p className="text-xs font-bold uppercase tracking-widest text-kerala-green-dark">Kerala kitchen</p>
          <h2 className="mt-2 font-display text-3xl font-bold">{recipe?.title || dest.name}</h2>
          {recipe && <p className="mt-2 text-sm">{recipe.yield} · {recipe.time}</p>}
          <div className="mt-7 grid items-start gap-8 md:grid-cols-[2fr_3fr]">
            {ingredients.length > 0 && (
              <aside className="rounded-2xl bg-card-beige shadow-card p-6">
                <h3 className={h2}>Ingredients</h3>
                <ul className="mt-3 divide-y divide-muted-border">
                  {ingredients.map((item, i) => <li key={i} className="py-3 text-sm leading-relaxed">{item}</li>)}
                </ul>
              </aside>
            )}
            {steps.length > 0 && (
              <div>
                <h3 className={h2}>Preparation</h3>
                <ol className="mt-4 list-decimal space-y-5 pl-6 marker:font-bold marker:text-kerala-green">
                  {steps.map((step, i) => <li key={i} className="pl-2 leading-relaxed">{step}</li>)}
                </ol>
                {recipe && <p className="mt-6 border-l-4 border-kerala-green pl-4 leading-relaxed">{recipe.serving}</p>}
              </div>
            )}
          </div>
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
