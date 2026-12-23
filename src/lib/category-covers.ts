import { destinationPhoto } from "./destination-photo.ts";

type Card = {
  slug: string;
  name: string;
  category_id?: string | null;
  thumbnail?: string | null;
  cover_image?: string | null;
};

const preferred = new Set([
  "varkala-beach", "sree-padmanabhaswamy-temple", "athirappilly-waterfalls",
  "alleppey-houseboat-cruise", "gavi", "thrissur-pooram-festival",
  "kathakali-kerala-kathakali-centre", "ayurveda-palakkad",
  "sadhya-experience-tvm", "munnar-tea-gardens",
]);

/** Only the current published cards determine membership, even after recategorization. */
export function categoryCovers(cards: readonly Card[]) {
  const covers = new Map<string, { image: string; photoAlt: string; photoPosition?: string }>();
  for (const card of cards) {
    const id = card.category_id;
    if (!id || (covers.has(id) && !preferred.has(card.slug))) continue;
    const uploaded = card.thumbnail || card.cover_image;
    const photo = destinationPhoto(card.slug, uploaded);
    const image = uploaded || photo?.src;
    if (image) covers.set(id, {
      image,
      photoAlt: photo?.caption ?? card.name,
      photoPosition: photo?.position,
    });
  }
  return covers;
}
