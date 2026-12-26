import UserBadges from "@/components/common/UserBadges";
import CopyLinkButton from "@/components/common/CopyLinkButton";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { after } from "next/server";
import { notFound } from "next/navigation";
import PageHero from "@/components/common/PageHero";
import { mediaImage } from "@/lib/images";
import { fetchStoryBySlug, fetchRelatedStories, recordStoryView, type ArticleWithRelations } from "@/services/storyService";
import { fetchDestinationComments } from "@/services/commentServer";
import EmptyState from "@/components/common/EmptyState";
import StoryContent from "@/app/(site)/stories/[slug]/StoryContent";
import StoryComments from "@/app/(site)/stories/[slug]/StoryComments";

export const dynamic = "force-dynamic";

interface StoryPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: StoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const story = await fetchStoryBySlug(slug);
  
  if (!story) {
    return {
      title: "Story Not Found",
    };
  }

  return {
    title: story.title,
    description: story.summary || `Read ${story.title} on Kerala Explorer Hub`,
    openGraph: {
      title: story.title,
      description: story.summary || undefined,
      images: story.featured_image ? [story.featured_image] : undefined,
      type: "article",
      publishedTime: story.published_at || undefined,
      authors: story.author?.full_name ? [story.author.full_name] : undefined,
    },
  };
}

export default async function StoryPage({ params }: StoryPageProps) {
  const { slug } = await params;
  const story = await fetchStoryBySlug(slug);

  if (!story) {
    notFound();
  }

  // Keep the analytics write outside rendering and within the Worker request lifetime.
  after(() => recordStoryView(story.id));

  // Fetch related stories
  const relatedStories = await fetchRelatedStories(
    story.id,
    story.district_id,
    story.category_id,
    4
  );

  // Fetch comments
  const { comments: initialComments, totalCount: commentCount } = await fetchDestinationComments({
    articleId: story.id,
    sort: "newest",
    page: 1,
    limit: 10,
  });

  const readingTime = story.reading_time || 5;
  const publishDate = story.published_at
    ? new Date(story.published_at).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";
  const updateDate = story.updated_at
    ? new Date(story.updated_at).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <div>
      {/* Breadcrumbs */}
      <nav className="mx-auto max-w-4xl px-4 py-4 sm:px-6">
        <ol className="flex items-center gap-2 text-sm text-ink-soft">
          <li>
            <Link href="/" className="hover:text-kerala-green">
              Home
            </Link>
          </li>
          <li>/</li>
          <li>
            <Link href="/stories" className="hover:text-kerala-green">
              Stories
            </Link>
          </li>
          <li>/</li>
          <li className="text-ink">{story.title}</li>
        </ol>
      </nav>

      {/* Hero Section */}
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="mb-8">
          {/* Meta Badges */}
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {story.district && (
              <Link
                href={`/stories?district=${story.district.slug}`}
                className="rounded-full bg-kerala-green/10 px-3 py-1 font-medium text-kerala-green hover:bg-kerala-green/20"
              >
                {story.district.name}
              </Link>
            )}
            {story.category && (
              <Link
                href={`/stories?category=${story.category.slug}`}
                className="rounded-full bg-spice/10 px-3 py-1 font-medium text-spice hover:bg-spice/20"
              >
                {story.category.name}
              </Link>
            )}
            <span className="text-ink-soft">·</span>
            <span className="text-ink-soft">{readingTime} min read</span>
            {publishDate && <span className="text-ink-soft">· {publishDate}</span>}
          </div>

          {/* Title */}
          <h1 className="mt-4 font-display text-4xl font-semibold text-ink sm:text-5xl">
            {story.title}
          </h1>

          {/* Summary */}
          {story.summary && (
            <p className="mt-4 text-xl text-ink-soft">{story.summary}</p>
          )}

          {/* Author Card */}
          <div className="mt-6 flex items-center gap-4">
            {story.author?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={story.author.avatar_url}
                alt={story.author.full_name || "Author"}
                className="h-12 w-12 rounded-full object-cover"
              />
            ) : (
              <div className="h-12 w-12 rounded-full bg-sand" />
            )}
            <div>
              <p className="font-medium text-ink">
                {story.author?.full_name || "Anonymous"} <UserBadges badges={story.author?.badges} />
              </p>
              <p className="text-sm text-ink-soft">
                {updateDate ? `Updated ${updateDate}` : ""}
              </p>
            </div>
          </div>
        </div>

        {/* Hero Image */}
        <div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-sand-light">
          {story.featured_image ? (
            <Image
              src={story.featured_image}
              alt={story.title}
              fill
              priority
              sizes="(min-width: 1024px) 66vw, 100vw"
              className="object-cover"
            />
          ) : (
            <Image
              src={mediaImage(story.featured_image, story.slug, 1200, 675)}
              alt={story.title}
              fill
              priority
              sizes="(min-width: 1024px) 66vw, 100vw"
              className="object-cover"
            />
          )}
        </div>
      </div>

      {/* Content Section */}
      <div className="mx-auto mt-12 max-w-4xl px-4 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[1fr,300px]">
          {/* Main Content */}
          <div className="min-w-0">
            <StoryContent story={story} />
            
            {/* End Author Section */}
            <div className="mt-16 rounded-2xl bg-card-beige shadow-card p-6">
              <div className="flex items-center gap-4">
                {story.author?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={story.author.avatar_url}
                    alt={story.author.full_name || "Author"}
                    className="h-16 w-16 rounded-full object-cover"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-full bg-sand" />
                )}
                <div>
                  <p className="font-display text-lg font-semibold text-ink">
                    Written by {story.author?.full_name || "Anonymous"} <UserBadges badges={story.author?.badges} />
                  </p>
                  <p className="mt-1 text-sm text-ink-soft">
                    Travel enthusiast sharing experiences from Kerala
                  </p>
                </div>
              </div>
            </div>

            {/* Comments Section */}
            <div className="mt-16">
              <StoryComments 
                articleId={story.id}
                initialComments={initialComments}
                commentCount={commentCount}
              />
            </div>
          </div>

          {/* Sidebar */}
          <aside className="hidden lg:block">
            {/* Share Buttons */}
            <div className="rounded-2xl bg-card-beige shadow-card p-6">
              <h3 className="font-display text-lg font-semibold text-ink">
                Share this story
              </h3>
              <div className="mt-4 flex gap-2">
                <button
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-sand-light text-ink-soft transition-colors hover:bg-kerala-green hover:text-white"
                  aria-label="Share on Twitter"
                >
                  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </button>
                <button
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-sand-light text-ink-soft transition-colors hover:bg-kerala-green hover:text-white"
                  aria-label="Share on Facebook"
                >
                  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                </button>
                <CopyLinkButton className="flex h-10 w-10 items-center justify-center rounded-full bg-sand-light text-ink-soft transition-colors hover:bg-kerala-green hover:text-white">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </CopyLinkButton>
              </div>
            </div>

            {/* Tags */}
            {story.tags && story.tags.length > 0 && (
              <div className="mt-6 rounded-2xl bg-card-beige shadow-card p-6">
                <h3 className="font-display text-lg font-semibold text-ink">
                  Tags
                </h3>
                <div className="mt-4 flex flex-wrap gap-2">
                  {story.tags.map((tag) => (
                    <Link
                      key={tag}
                      href={`/stories?tag=${tag}`}
                      className="rounded-full bg-sand-light px-3 py-1.5 text-sm text-ink-soft transition-colors hover:bg-kerala-green hover:text-white"
                    >
                      #{tag}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Related Stories */}
            {relatedStories.length > 0 && (
              <div className="mt-6 rounded-2xl bg-card-beige shadow-card p-6">
                <h3 className="font-display text-lg font-semibold text-ink">
                  Related Stories
                </h3>
                <div className="mt-4 space-y-4">
                  {relatedStories.map((relatedStory) => (
                    <Link
                      key={relatedStory.id}
                      href={`/stories/${relatedStory.slug}`}
                      className="block group"
                    >
                      <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-sand-light mb-2">
                        {relatedStory.featured_image ? (
                          <Image
                            src={relatedStory.featured_image}
                            alt={relatedStory.title}
                            fill
                            loading="lazy"
                            sizes="300px"
                            className="object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <Image
                            src={mediaImage(relatedStory.featured_image, relatedStory.slug, 400, 250)}
                            alt={relatedStory.title}
                            fill
                            loading="lazy"
                            sizes="300px"
                            className="object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        )}
                      </div>
                      <h4 className="font-medium text-ink line-clamp-2 group-hover:text-kerala-green">
                        {relatedStory.title}
                      </h4>
                      <p className="mt-1 text-xs text-ink-soft">
                        {relatedStory.reading_time || 5} min read
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
