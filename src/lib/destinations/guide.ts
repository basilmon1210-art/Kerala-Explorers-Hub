// Older entries are stored as destinations even when they describe a dish or art form.
// Keep their original slugs and IDs for links, photos and saved items.
const dishes = new Map([
  ["sadhya-experience-tvm", "Kerala Sadhya"],
  ["karimeen-trail-kumarakom", "Karimeen Pollichathu"],
  ["malabar-cuisine-trail-kozhikode", "Malabar Chicken Biriyani"],
  ["toddy-shop-cuisine-alappuzha", "Kappa and Kerala Fish Curry"],
]);

export function dishName(slug: string) {
  return dishes.get(slug);
}

export function guideKind(item: {
  slug: string;
  content_type?: string;
  category?: { slug: string } | null;
  subcategory?: { slug: string } | null;
}) {
  if (item.content_type === "food" || item.category?.slug === "culinary" || dishes.has(item.slug)) return "food";
  if (item.category?.slug === "arts-culture" || item.subcategory?.slug === "theyyam" ||
      item.slug === "theyyam-parassinikadavu") return "culture";
  return "place";
}
