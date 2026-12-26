import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import PageHero from "@/components/common/PageHero";
import { tileImage } from "@/lib/images";
import { fetchStoriesByAuthor } from "@/services/storyService";
import EmptyState from "@/components/common/EmptyState";
import MyStoriesList from "@/app/(site)/stories/my-stories/MyStoriesList";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "My Stories",
  description: "Manage your published and draft stories.",
};

export default async function MyStoriesPage() {
  const user = await requireUser("/stories/my-stories");

  const [drafts, pending, published] = await Promise.all([
    fetchStoriesByAuthor(user.uid, "draft"),
    fetchStoriesByAuthor(user.uid, "pending"),
    fetchStoriesByAuthor(user.uid, "published"),
  ]);

  return (
    <div>
      <PageHero
        crumb="Stories · My Stories"
        title="My Stories"
        subtitle="Manage your travel stories and track their status"
        image={tileImage("kerala-my-stories", 1600, 600)}
      />

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        {/* Stats Overview */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl bg-card-beige shadow-card p-6">
            <p className="text-3xl font-semibold text-kerala-green">{drafts.length}</p>
            <p className="mt-1 text-sm text-ink-soft">Drafts</p>
          </div>
          <div className="rounded-2xl bg-card-beige shadow-card p-6">
            <p className="text-3xl font-semibold text-spice">{pending.length}</p>
            <p className="mt-1 text-sm text-ink-soft">Pending Review</p>
          </div>
          <div className="rounded-2xl bg-card-beige shadow-card p-6">
            <p className="text-3xl font-semibold text-ink">{published.length}</p>
            <p className="mt-1 text-sm text-ink-soft">Published</p>
          </div>
          <div className="rounded-2xl bg-card-beige shadow-card p-6">
            <p className="text-3xl font-semibold text-ink-soft">
              {published.reduce((sum, story) => sum + (story.views || 0), 0)}
            </p>
            <p className="mt-1 text-sm text-ink-soft">Total Views</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-8 border-b border-ink/10">
          <div className="flex gap-8">
            <button className="border-b-2 border-kerala-green pb-3 text-sm font-medium text-kerala-green">
              All Stories
            </button>
            <button className="border-b-2 border-transparent pb-3 text-sm font-medium text-ink-soft hover:text-ink">
              Drafts ({drafts.length})
            </button>
            <button className="border-b-2 border-transparent pb-3 text-sm font-medium text-ink-soft hover:text-ink">
              Pending ({pending.length})
            </button>
            <button className="border-b-2 border-transparent pb-3 text-sm font-medium text-ink-soft hover:text-ink">
              Published ({published.length})
            </button>
          </div>
        </div>

        {/* Stories List */}
        <div className="mt-8">
          <MyStoriesList
            drafts={drafts}
            pending={pending}
            published={published}
          />
        </div>
      </div>
    </div>
  );
}
