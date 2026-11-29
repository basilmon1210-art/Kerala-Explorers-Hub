import PhotoTile from "@/components/common/PhotoTile";
import { mediaImage } from "@/lib/images";
import type { DestinationWithRelations } from "@/types/entities";

interface DestinationCardProps {
  destination: DestinationWithRelations;
}

/** Photo-tile destination card: image, gradient, serif title, district line. */
export default function DestinationCard({ destination }: DestinationCardProps) {
  const { name, slug, district, rating } = destination;

  return (
    <PhotoTile
      href={`/destinations/${slug}`}
      title={name}
      subtitle={district?.name}
      image={mediaImage(destination.thumbnail ?? destination.cover_image, slug, 640, 480)}
      badge={rating > 0 ? `★ ${rating.toFixed(1)}` : undefined}
    />
  );
}
