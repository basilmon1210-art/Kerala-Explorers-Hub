import Image from "next/image";
import Link from "next/link";

interface PhotoTileProps {
  href: string;
  title: string;
  subtitle?: string;
  image: string;
  photoPosition?: string;
  photoAlt?: string;
  badge?: string;
  tall?: boolean;
  /** Set for above-the-fold tiles (first row) to skip lazy-loading. */
  priority?: boolean;
}

/**
 * PhotoTile — rounded photo card with bottom gradient + bold title,
 * the core visual unit of the mock-ups (categories, districts, destinations).
 *
 * Bundled destination WebPs are already optimized. Reuse their immutable
 * URLs across cards and hero images, and lazy load below the fold.
 */
export default function PhotoTile({
  href,
  title,
  subtitle,
  image,
  photoPosition,
  photoAlt,
  badge,
  tall = false,
  priority = false,
}: PhotoTileProps) {
  const bundled = image.startsWith("/destination-photos/");
  return (
    <Link
      href={href}
      className={`card-lift tile-zoom group relative block overflow-hidden rounded-3xl bg-card-beige ${
        tall ? "aspect-[3/4]" : bundled ? "w-full aspect-[4/3] min-h-44" : "aspect-[4/3]"
      }`}
    >
      <Image
        src={image}
        alt={photoAlt ?? title}
        unoptimized={bundled}
        style={photoPosition ? { objectPosition: photoPosition } : undefined}
        fill
        priority={priority}
        loading={priority ? undefined : "lazy"}
        sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 45vw"
        className="object-cover"
      />
      <div
        className={`absolute inset-0 bg-gradient-to-t from-black/80 to-transparent transition-opacity duration-300 group-hover:from-black/85 ${
          bundled ? "via-black/35 lg:via-black/20" : "via-black/15"
        }`}
      />
      {badge && (
        <span className="glass absolute right-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold text-white">
          {badge}
        </span>
      )}
      <div className={`absolute inset-x-0 bottom-0 transition-transform duration-300 group-hover:-translate-y-1 ${
        bundled ? "p-3 lg:p-4" : "p-4"
      }`}>
        <h3 className={`font-display font-extrabold tracking-tight text-white ${
          bundled ? "text-sm leading-tight [overflow-wrap:anywhere] sm:text-base lg:text-lg lg:leading-snug" : "text-lg leading-snug"
        }`}>
          {title}
        </h3>
        {subtitle && (
          <p className="mt-0.5 line-clamp-1 text-xs font-medium text-white/70">{subtitle}</p>
        )}
      </div>
    </Link>
  );
}
