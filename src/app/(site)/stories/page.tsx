import UserBadges from "@/components/common/UserBadges";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import PageHero from "@/components/common/PageHero";
import { mediaImage, tileImage } from "@/lib/images";
import { fetchStories, type ArticleWithRelations } from "@/services/storyService";
import { fetchDistricts, fetchCategories } from "@/services/taxonomyService";
import EmptyState from "@/components/common/EmptyState";
import type { District, Category } from "@/types/entities";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Community Stories",
  description: "Real travel experiences and insights shared by fellow explorers.",
};

interface StoriesPageProps {
  searchParams: Promise<{ sort?: string; district?: string; category?: string }>;
}

export default async function StoriesPage({ searchParams }: StoriesPageProps) {
  const { sort = "newest", district: districtSlug, category: categorySlug } = await searchParams;
  
  const validSort = ["newest", "popular", "trending", "editors_picks"].includes(sort) 
    ? sort as "newest" | "popular" | "trending" | "editors_picks"
    : "newest";

  const [stories, districts, categories] = await Promise.all([
    fetchStories({ sortBy: validSort, districtSlug, categorySlug, limit: 24 }),
    fetchDistricts(),
    fetchCategories(),
  ]);

  return (
    <div>
      <PageHero
        crumb="Stories"
        title="Community Stories"
        subtitle="Real travel experiences and insights shared by fellow explorers"
        image={tileImage("kerala-stories", 1600, 600)}
      />

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-spice">
              Community
            </p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-ink">
              Stories from Kerala
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              {stories.length} story{stories.length !== 1 ? "ies" : ""} published
            </p>
          </div>
          <Link
            href="/stories/write"
            className="inline-flex items-center rounded-full bg-kerala-green px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light"
          >
            Write your story
          </Link>
        </div>

        {/* Filters */}
        <div className="mt-8 flex flex-wrap gap-3">
          {/* Sort */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-soft">Sort:</span>
            <div className="flex flex-wrap gap-1">
              {[
                { value: "newest", label: "Newest" },
                { value: "popular", label: "Popular" },
                { value: "trending", label: "Trending" },
                { value: "editors_picks", label: "Editor's Picks" },
              ].map((option) => (
                <Link
                  key={option.value}
                  href={`/stories?sort=${option.value}${districtSlug ? `&district=${districtSlug}` : ""}${categorySlug ? `&category=${categorySlug}` : ""}`}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    sort === option.value
                      ? "bg-kerala-green text-white"
                      : "bg-white text-ink-soft hover:bg-sand-light"
                  }`}
                >
                  {option.label}
                </Link>
              ))}
            </div>
          </div>

          {/* District Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-soft">District:</span>
            <div className="flex flex-wrap gap-1">
              <Link
                href={`/stories?sort=${sort}${categorySlug ? `&category=${categorySlug}` : ""}`}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  !districtSlug
                    ? "bg-kerala-green text-white"
                    : "bg-white text-ink-soft hover:bg-sand-light"
                }`}
              >
                All
              </Link>
              {districts.slice(0, 6).map((district: District) => (
                <Link
                  key={district.id}
                  href={`/stories?sort=${sort}&district=${district.slug}${categorySlug ? `&category=${categorySlug}` : ""}`}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    districtSlug === district.slug
                      ? "bg-kerala-green text-white"
                      : "bg-white text-ink-soft hover:bg-sand-light"
                  }`}
                >
                  {district.name}
                </Link>
              ))}
            </div>
          </div>

          {/* Category Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-ink-soft">Category:</span>
            <div className="flex flex-wrap gap-1">
              <Link
                href={`/stories?sort=${sort}${districtSlug ? `&district=${districtSlug}` : ""}`}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  !categorySlug
                    ? "bg-kerala-green text-white"
                    : "bg-white text-ink-soft hover:bg-sand-light"
                }`}
              >
                All
              </Link>
              {categories.slice(0, 6).map((category: Category) => (
                <Link
                  key={category.id}
                  href={`/stories?sort=${sort}&category=${category.slug}${districtSlug ? `&district=${districtSlug}` : ""}`}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    categorySlug === category.slug
                      ? "bg-kerala-green text-white"
                      : "bg-white text-ink-soft hover:bg-sand-light"
                  }`}
                >
                  {category.name}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Stories Grid */}
        {stories.length === 0 ? (
          <EmptyState
            title="No stories found"
            message="Be the first to share your Kerala travel experience!"
            actionLabel="Write a story"
            actionHref="/stories/write"
          />
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {stories.map((story: ArticleWithRelations) => (
              <StoryCard key={story.id} story={story} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StoryCard({ story }: { story: ArticleWithRelations }) {
  const readingTime = story.reading_time || 5;
  const publishDate = story.published_at
    ? new Date(story.published_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <Link
      href={`/stories/${story.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl bg-card-beige shadow-card transition-all hover:shadow-card-hover"
    >
      {/* Cover Image */}
      <div className="relative aspect-[16/10] overflow-hidden bg-sand-light">
        {story.featured_image ? (
          <Image
            src={story.featured_image}
            alt={story.title}
            fill
            loading="lazy"
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <Image
            src={mediaImage(story.featured_image, story.slug, 640, 400)}
            alt={story.title}
            fill
            loading="lazy"
            sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
        {story.featured && (
          <div className="absolute left-3 top-3 rounded-full bg-spice px-3 py-1 text-xs font-semibold text-white">
            Featured
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-5">
        {/* Meta */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
          {story.district && (
            <span className="rounded-full bg-sand-light px-2 py-0.5">
              {story.district.name}
            </span>
          )}
          {story.category && (
            <span className="rounded-full bg-sand-light px-2 py-0.5">
              {story.category.name}
            </span>
          )}
          <span>·</span>
          <span>{readingTime} min read</span>
          {publishDate && <span>· {publishDate}</span>}
        </div>

        {/* Title */}
        <h3 className="mt-3 font-display text-lg font-semibold text-ink line-clamp-2 group-hover:text-kerala-green">
          {story.title}
        </h3>

        {/* Summary */}
        {story.summary && (
          <p className="mt-2 line-clamp-2 text-sm text-ink-soft">
            {story.summary}
          </p>
        )}

        {/* Author & Stats */}
        <div className="mt-auto pt-4 flex items-center justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {story.author?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={story.author.avatar_url}
                alt={story.author.full_name || "Author"}
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <div className="h-6 w-6 rounded-full bg-sand" />
            )}
            <span className="text-xs text-ink-soft">
              {story.author?.full_name || "Anonymous"} <UserBadges badges={story.author?.badges} max={1} />
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-ink-soft">
            <span className="flex items-center gap-1">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              {story.views || 0}
            </span>
            <span className="flex items-center gap-1">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
              {story.like_count || 0}
            </span>
            <span className="flex items-center gap-1">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </svg>
              {story.comment_count || 0}
            </span>
          </div>
        </div>

        {/* Tags */}
        {story.tags && story.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {story.tags.slice(0, 3).map((tag: string) => (
              <span
                key={tag}
                className="text-xs text-ink-soft/60"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
