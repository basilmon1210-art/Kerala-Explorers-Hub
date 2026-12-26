import DestinationGallery from "@/components/destinations/DestinationGallery";
import { directionsUrl, resolveEntryFee } from "@/lib/destinations/entryFee";
import type { DestinationGalleryItem, DestinationWithRelations } from "@/types/entities";

const card = "rounded-2xl bg-card-beige shadow-card p-5";
const cardTitle = "text-sm font-bold uppercase tracking-wide text-kerala-green";
const h2 = "font-display text-xl font-bold text-kerala-green";

/** Overview tab for an actual tourist destination: About, History, Things to Do, Essential Information. */
export default function DestinationOverview({
  dest,
  gallery,
}: {
  dest: DestinationWithRelations;
  gallery: DestinationGalleryItem[];
}) {
  const fee = resolveEntryFee(dest);
  const hasCoords = typeof dest.latitude === "number" && typeof dest.longitude === "number";
  const thingsToDo = (dest.things_to_do ?? []).filter(Boolean);
  const intro = dest.description ?? dest.short_description;

  // Small OpenStreetMap embed centred on the destination's real coordinates.
  const d = 0.01;
  const mapSrc = hasCoords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${dest.longitude! - d}%2C${dest.latitude! - d}%2C${dest.longitude! + d}%2C${dest.latitude! + d}&layer=mapnik&marker=${dest.latitude}%2C${dest.longitude}`
    : null;

  return (
    <div className="space-y-10">
      {/* A. About */}
      <section aria-labelledby="about-heading">
        <h2 id="about-heading" className={h2}>About {dest.name}</h2>
        {intro && <p className="mt-3 text-lg leading-relaxed text-ink">{intro}</p>}
        {dest.description && dest.short_description && dest.short_description !== dest.description && (
          <p className="mt-3 leading-relaxed text-ink-soft">{dest.short_description}</p>
        )}
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {dest.district && (
            <div className={card}>
              <dt className={cardTitle}>District</dt>
              <dd className="mt-1 text-ink">{dest.district.name}</dd>
            </div>
          )}
          {dest.category && (
            <div className={card}>
              <dt className={cardTitle}>Category</dt>
              <dd className="mt-1 text-ink">
                {dest.category.name}
                {dest.subcategory ? ` · ${dest.subcategory.name}` : ""}
              </dd>
            </div>
          )}
          {dest.nearest_airport && (
            <div className={card}>
              <dt className={cardTitle}>Nearest airport</dt>
              <dd className="mt-1 text-ink">{dest.nearest_airport}</dd>
            </div>
          )}
          {dest.nearest_railway && (
            <div className={card}>
              <dt className={cardTitle}>Nearest railway</dt>
              <dd className="mt-1 text-ink">{dest.nearest_railway}</dd>
            </div>
          )}
          {dest.parking && (
            <div className={card}>
              <dt className={cardTitle}>Parking</dt>
              <dd className="mt-1 text-ink">{dest.parking}</dd>
            </div>
          )}
        </dl>
      </section>

      {/* Photo gallery (admin-managed) */}
      <DestinationGallery images={gallery} destinationName={dest.name} />

      {/* B. History — only when real historical information exists */}
      {dest.history && (
        <section aria-labelledby="history-heading">
          <h2 id="history-heading" className={h2}>History</h2>
          <p className="mt-3 leading-relaxed text-ink-soft">{dest.history}</p>
        </section>
      )}

      {/* C. Things to do — only activities recorded for this destination */}
      {thingsToDo.length > 0 && (
        <section aria-labelledby="todo-heading">
          <h2 id="todo-heading" className={h2}>Things to Do</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {thingsToDo.map((t) => (
              <li key={t} className="flex gap-3 rounded-xl bg-card-beige px-4 py-3 text-ink">
                <span aria-hidden className="text-spice">✦</span>
                {t}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* D. Essential information */}
      <section aria-labelledby="essentials-heading">
        <h2 id="essentials-heading" className={h2}>Essential Information</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className={card}>
            <h3 className={cardTitle}>Entry fee</h3>
            <p className="mt-1 text-sm text-ink">
              {fee.kind === "free" && (
                <span className="rounded-full bg-kerala-green px-3 py-0.5 text-xs font-bold text-white">FREE</span>
              )}
              {fee.kind === "paid" && <span className="font-semibold">{fee.label}</span>}
              {fee.kind === "unconfirmed" && <span className="text-ink-soft">{fee.label}</span>}
            </p>
          </div>
          {dest.best_time && (
            <div className={card}>
              <h3 className={cardTitle}>Best time to visit</h3>
              <p className="mt-1 text-sm text-ink">{dest.best_time}</p>
            </div>
          )}
          {dest.opening_hours && (
            <div className={card}>
              <h3 className={cardTitle}>Opening hours</h3>
              <p className="mt-1 text-sm text-ink">{dest.opening_hours}</p>
            </div>
          )}
          <div className={card}>
            <h3 className={cardTitle}>Location</h3>
            {dest.district && <p className="mt-1 text-sm text-ink">{dest.district.name}, Kerala</p>}
            {dest.address && <p className="mt-1 text-sm text-ink-soft">{dest.address}</p>}
            {hasCoords && (
              <p className="mt-1 text-xs text-ink-soft">
                {dest.latitude!.toFixed(5)}, {dest.longitude!.toFixed(5)}
              </p>
            )}
            <a
              href={directionsUrl(dest)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block text-sm font-semibold text-spice hover:text-spice-dark"
            >
              Get directions →
            </a>
          </div>
        </div>

        {mapSrc && (
          <div className="mt-4 overflow-hidden rounded-2xl bg-card-beige shadow-card">
            <iframe
              title={`Map of ${dest.name}`}
              src={mapSrc}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-72 w-full"
            />
          </div>
        )}
      </section>

      {/* Existing content kept: traveller tips + tags */}
      {dest.tips && dest.tips.length > 0 && (
        <section>
          <h2 className={h2}>Traveller Tips</h2>
          <ul className="mt-3 space-y-2">
            {dest.tips.map((tip, i) => (
              <li key={i} className="flex gap-3 text-ink-soft">
                <span aria-hidden className="text-spice">✦</span>
                {tip}
              </li>
            ))}
          </ul>
        </section>
      )}
      {dest.tags && dest.tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {dest.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-sand-light px-3 py-1 text-xs font-medium text-kerala-green">
              #{tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
