import Link from "next/link";
import PhotoTile from "@/components/common/PhotoTile";
import { mediaImage } from "@/lib/images";
import type { District } from "@/types/entities";

interface DistrictHighlightsProps {
  districts: District[];
}

/** District highlights section for the landing page. */
export default function DistrictHighlights({ districts }: DistrictHighlightsProps) {
  if (districts.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Explore by District
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Discover the diverse regions of Kerala
          </p>
        </div>
        <Link
          href="/districts"
          className="text-sm font-bold text-kerala-green hover:text-spice"
        >
          View all →
        </Link>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {districts.map((district) => (
          <PhotoTile
            key={district.id}
            href={`/districts/${district.slug}`}
            title={district.name}
            subtitle={district.description ?? undefined}
            image={mediaImage(district.hero_image, `district-${district.slug}`, 640, 480)}
          />
        ))}
      </div>
    </section>
  );
}
