import Image from "next/image";
import Link from "next/link";

interface PhotoTileProps {
  href: string;
  title: string;
  subtitle?: string;
  image: string;
  badge?: string;
  tall?: boolean;
  /** Set for above-the-fold tiles (first row) to skip lazy-loading. */
  priority?: boolean;
}

/**
 * PhotoTile — rounded photo card with bottom gradient + bold title,
 * the core visual unit of the mock-ups (categories, districts, destinations).
 *
 * Uses next/image so every tile gets automatic responsive sizing,
 * lazy-loading below the fold, and AVIF/WebP conversion — the raw <img>
 * this replaced downloaded a full-size JPEG for every single card.
 */
export default function PhotoTile({
  href,
  title,
  subtitle,
  image,
  badge,
  tall = false,
  priority = false,
}: PhotoTileProps) {
  return (
    <Link
      href={href}
      className={`card-lift tile-zoom group relative block overflow-hidden rounded-3xl bg-coffee ${
        tall ? "aspect-[3/4]" : "aspect-[4/3]"
      }`}
    >
      <Image
        src={image}
        alt={title}
        fill
        priority={priority}
        loading={priority ? undefined : "lazy"}
        sizes="(min-width: 1024px) 22vw, (min-width: 640px) 30vw, 45vw"
        className="object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent transition-opacity duration-300 group-hover:from-black/85" />
      {badge && (
        <span className="glass absolute right-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold text-white">
          {badge}
        </span>
      )}
      <div className="absolute inset-x-0 bottom-0 p-4 transition-transform duration-300 group-hover:-translate-y-1">
        <h3 className="font-display text-lg font-extrabold leading-snug tracking-tight text-white">
          {title}
        </h3>
        {subtitle && (
          <p className="mt-0.5 line-clamp-1 text-xs font-medium text-white/70">{subtitle}</p>
        )}
      </div>
    </Link>
  );
}
