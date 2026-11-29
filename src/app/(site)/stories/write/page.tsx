import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import PageHero from "@/components/common/PageHero";
import { tileImage } from "@/lib/images";
import { requireActiveUser } from "@/lib/auth/guards";
import { adminDb } from "@/lib/firebase/firestore";
import { fetchCategories, fetchDistricts } from "@/services/taxonomyService";
import StoryForm from "./StoryForm";

export const metadata: Metadata = {
  title: "Write a Story",
  description: "Share your Kerala travel experience with the community.",
  robots: { index: false },
};

/**
 * Signed-out visitors are sent to /login and returned here afterwards; suspended or banned
 * accounts go to /account-restricted. This is enforced on the SERVER (the page is rendered
 * per request) — the form never reaches an unauthenticated browser.
 */
export default async function WriteStoryPage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  const { draft } = await searchParams;
  const safeDraft = draft && /^[A-Za-z0-9_-]{1,64}$/.test(draft) ? draft : null;
  const user = await requireActiveUser(safeDraft ? `/stories/write?draft=${safeDraft}` : "/stories/write");

  const [districts, categories] = await Promise.all([fetchDistricts(), fetchCategories()]);

  // Editing: the story must exist AND belong to the signed-in user.
  let initial: Record<string, string> | undefined;
  if (safeDraft) {
    const story = await adminDb.get<Record<string, any>>("articles", safeDraft);
    if (!story || story.author_id !== user.uid) redirect("/stories/my-stories");
    initial = {
      title: story.title ?? "",
      excerpt: story.summary ?? "",
      body: story.content ?? "",
      // The form's selects use slugs.
      district: districts.find((d) => d.id === story.district_id)?.slug ?? "",
      category: categories.find((c) => c.id === story.category_id)?.slug ?? "",
      reading: String(story.reading_time ?? 5),
      tags: (story.tags ?? []).join(", "),
      coverImageUrl: story.featured_image ?? "",
    };
  }

  return (
    <div>
      <PageHero
        crumb="Stories · Write"
        title="Community Stories"
        subtitle="Read travel experiences and insights shared by fellow explorers"
        image={tileImage("kerala-write-story", 1600, 600)}
      />

      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h2 className="font-display text-2xl font-semibold text-ink">{safeDraft ? "Edit your story" : "Write a story"}</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Build a personal story, submit when ready — a moderator reviews it before it goes live.
        </p>

        <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-2xl bg-sand-light/50" />}>
          <StoryForm districts={districts} categories={categories} initial={initial} />
        </Suspense>
      </div>
    </div>
  );
}
