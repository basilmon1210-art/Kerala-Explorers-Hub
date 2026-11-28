import Link from "next/link";
import PhotoTile from "@/components/common/PhotoTile";
import { mediaImage } from "@/lib/images";
import type { DestinationWithRelations } from "@/types/entities";

interface FeaturedDestinationsProps {
  destinations: DestinationWithRelations[];
}

/** Featured destinations carousel section for the landing page. */
export default function FeaturedDestinations({ destinations }: FeaturedDestinationsProps) {
  if (destinations.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
            Featured Destinations
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Handpicked gems you shouldn&apos;t miss
          </p>
        </div>
        <Link
          href="/destinations?featured=true"
          className="text-sm font-medium text-kerala-green hover:text-spice"
        >
          View all →
        </Link>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {destinations.map((dest) => (
          <PhotoTile
            key={dest.id}
            href={`/destinations/${dest.slug}`}
            title={dest.name}
            subtitle={dest.district?.name}
            image={mediaImage(dest.thumbnail ?? dest.cover_image, dest.slug, 600, 800)}
            badge="Featured"
            tall
          />
        ))}
      </div>
    </section>
  );
}
