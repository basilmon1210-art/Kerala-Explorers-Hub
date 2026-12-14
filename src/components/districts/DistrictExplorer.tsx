import PhotoTile from "@/components/common/PhotoTile";
import LoadingSkeleton from "@/components/common/LoadingSkeleton";
import EmptyState from "@/components/common/EmptyState";
import { mediaImage } from "@/lib/images";
import type { District } from "@/types/entities";

interface DistrictExplorerProps {
  districts: District[];
  destinationCounts?: Record<string, number>;
  isLoading?: boolean;
}

/** Grid of the 14 districts as photo tiles — Decision Tree branch 1 entry. */
export default function DistrictExplorer({
  districts,
  destinationCounts = {},
  isLoading = false,
}: DistrictExplorerProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        <LoadingSkeleton count={14} />
      </div>
    );
  }

  if (districts.length === 0) {
    return (
      <EmptyState
        title="No districts found"
        message="Districts will apare here once the database is configured."
      />
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {districts.map((district) => (
        <PhotoTile
          key={district.id}
          href={`/districts/${district.slug}`}
          title={district.name}
          subtitle={
            destinationCounts[district.id]
              ? `${destinationCounts[district.id]} destinations`
              : district.best_season
              ? `Best: ${district.best_season}`
              : undefined
          }
          image={mediaImage(district.hero_image, `district-${district.slug}`, 640, 480)}
        />
      ))}
    </div>
  );
}
