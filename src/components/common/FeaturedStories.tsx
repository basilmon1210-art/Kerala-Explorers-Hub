import Image from "next/image";
import Link from "next/link";
import UserBadges from "@/components/common/UserBadges";
import { mediaImage } from "@/lib/images";
import type { ArticleWithRelations } from "@/services/storyService";

/**
 * Homepage "Featured Stories": a horizontal scroll-snap rail. Pure CSS scrolling (touch, trackpad, keyboard) — no client
 * JavaScript. Only the first two cards fetch eagerly; the rest are lazy. Server component fed by fetchFeaturedStories().
 */
export default function FeaturedStories({ stories, heading, subheading }: { stories: ArticleWithRelations[]; heading: React.ReactNode; subheading: React.ReactNode }) {
  if (!stories.length) return null;
  return (
    <section aria-labelledby="featured-stories-h" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="featured-stories-h" className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{heading}</h2>
          <p className="mt-1 text-sm text-ink-soft">{subheading}</p>
        </div>
        <Link href="/stories" className="shrink-0 text-sm font-bold text-kerala-green hover:text-spice">All stories →</Link>
      </div>
      <ul className="-mx-4 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-4 [scrollbar-width:thin] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {stories.map((s, i) => {
          const name = s.author?.username ?? s.author?.full_name ?? "KEH contributor";
          const label = [s.district?.name, s.category?.name].filter(Boolean).join(" · ");
          return (
            <li key={s.id} className="w-[78%] shrink-0 snap-start sm:w-[44%] lg:w-[23.5%]">
              <Link href={`/stories/${s.slug}`} className="card-lift group block rounded-3xl bg-card-beige pb-4">
                <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-card-beige">
                  <Image
                    src={mediaImage(s.featured_image, s.slug, 480, 600)}
                    alt=""
                    fill
                    loading={i < 2 ? undefined : "lazy"}
                    sizes="(min-width: 1024px) 23vw, (min-width: 640px) 44vw, 78vw"
                    className="object-cover transition-transform duration-300 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  {label && <span className="glass absolute left-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-bold text-white">{label}</span>}
                </div>
                <h3 className="mt-3 px-4 line-clamp-2 font-display text-base font-extrabold leading-snug text-ink group-hover:text-kerala-green">{s.title}</h3>
                <p className="mt-2 px-4 flex items-center gap-2 text-xs text-ink-soft">
                  {s.author?.avatar_url ? (
                    <Image src={s.author.avatar_url} alt="" width={24} height={24} className="h-6 w-6 rounded-full object-cover" />
                  ) : (
                    <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-sand-light text-[11px] font-bold text-ink">{name.slice(0, 1).toUpperCase()}</span>
                  )}
                  <span className="truncate font-medium text-ink">{name}</span>
                  <UserBadges badges={s.author?.badges} max={0} />
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
