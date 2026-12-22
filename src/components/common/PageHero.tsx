import Image from "next/image";

interface PageHeroProps {
  title: string;
  subtitle?: string;
  crumb?: string;
  image: string;
}

/**
 * Dark photo banner with a bold title, used atop every listing page.
 * next/image gives this its `priority` treatment since it's the LCP
 * element on every page that uses it.
 */
export default function PageHero({ title, subtitle, crumb, image }: PageHeroProps) {
  const bundled = image.startsWith("/destination-photos/");
  return (
    <section className="relative flex h-64 items-center justify-center overflow-hidden bg-coffee text-center sm:h-72">
      <Image
        src={image}
        unoptimized={bundled}
        alt=""
        fill
        priority
        sizes="100vw"
        className={bundled ? "object-cover" : "object-cover opacity-55"}
      />
      <div
        className={bundled
          ? "absolute inset-0 bg-gradient-to-b from-deep-charcoal/35 via-deep-charcoal/65 to-deep-charcoal/60"
          : "absolute inset-0 bg-gradient-to-b from-coffee/70 via-coffee/40 to-coffee/85"}
      />
      <div className="relative px-4">
        {crumb && (
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/90">
            Home · {crumb}
          </p>
        )}
        <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
          {title}
        </h1>
        {subtitle && (
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/75">{subtitle}</p>
        )}
      </div>
    </section>
  );
}
