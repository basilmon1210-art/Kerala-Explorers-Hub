import PhotoTile from "@/components/common/PhotoTile";
import { destinationPhoto } from "@/lib/destination-photo";
import { mediaImage } from "@/lib/images";
import type { DestinationWithRelations } from "@/types/entities";

interface DestinationCardProps {
  destination: DestinationWithRelations;
  tall?: boolean;
  priority?: boolean;
  badge?: string;
}

/** One image choice for listings, home, search and related destinations. */
export default function DestinationCard({ destination, tall, priority, badge }: DestinationCardProps) {
  const { name, slug, district, rating } = destination;
  const uploaded = destination.thumbnail || destination.cover_image;
  const photo = destinationPhoto(slug, uploaded);

  return (
    <PhotoTile
      href={`/destinations/${slug}`}
      title={name}
      subtitle={district?.name}
      image={photo?.src ?? mediaImage(uploaded, slug, tall ? 600 : 640, tall ? 800 : 480)}
      photoPosition={photo?.position}
      photoAlt={photo?.caption}
      badge={badge ?? (rating > 0 ? `★ ${rating.toFixed(1)}` : undefined)}
      tall={tall}
      priority={priority}
    />
  );
}
