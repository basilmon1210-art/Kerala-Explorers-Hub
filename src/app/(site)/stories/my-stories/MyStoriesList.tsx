"use client";

import Link from "next/link";
import { deleteStoryAction } from "@/app/admin/actions";
import type { ArticleWithRelations } from "@/services/storyService";

interface MyStoriesListProps {
  drafts: ArticleWithRelations[];
  pending: ArticleWithRelations[];
  published: ArticleWithRelations[];
}

export default function MyStoriesList({ drafts, pending, published }: MyStoriesListProps) {
  const allStories = [...drafts, ...pending, ...published];

  const handleDelete = async (id: string, slug: string) => {
    if (!confirm(`Are you sure you want to delete "${slug}"?`)) return;

    const formData = new FormData();
    formData.append("id", id);
    await deleteStoryAction(formData);
  };

  if (allStories.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ink/15 bg-white/60 p-12 text-center">
        <p className="text-sm text-ink-soft">
          You haven&apos;t written any stories yet.
        </p>
        <Link
          href="/stories/write"
          className="mt-4 inline-block rounded-full bg-kerala-green px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light"
        >
          Write your first story
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Drafts */}
      {drafts.length > 0 && (
        <div>
          <h3 className="font-display text-lg font-semibold text-ink mb-4">Drafts</h3>
          <div className="space-y-3">
            {drafts.map((story) => (
              <StoryCard key={story.id} story={story} onDelete={() => handleDelete(story.id, story.slug)} />
            ))}
          </div>
        </div>
      )}

      {/* Pending Review */}
      {pending.length > 0 && (
        <div>
          <h3 className="font-display text-lg font-semibold text-ink mb-4">Pending Review</h3>
          <div className="space-y-3">
            {pending.map((story) => (
              <StoryCard key={story.id} story={story} onDelete={() => handleDelete(story.id, story.slug)} />
            ))}
          </div>
        </div>
      )}

      {/* Published */}
      {published.length > 0 && (
        <div>
          <h3 className="font-display text-lg font-semibold text-ink mb-4">Published</h3>
          <div className="space-y-3">
            {published.map((story) => (
              <StoryCard key={story.id} story={story} onDelete={() => handleDelete(story.id, story.slug)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StoryCard({ story, onDelete }: { story: ArticleWithRelations; onDelete: () => void }) {
  const getStatusBadge = (status: string) => {
    switch (status) {
      case "draft":
        return <span className="rounded-full bg-sand-light px-3 py-1 text-xs font-medium text-ink-soft">Draft</span>;
      case "pending":
        return <span className="rounded-full bg-spice/10 px-3 py-1 text-xs font-medium text-spice">Pending Review</span>;
      case "published":
        return <span className="rounded-full bg-kerala-green/10 px-3 py-1 text-xs font-medium text-kerala-green">Published</span>;
      case "rejected":
        return <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-600">Rejected</span>;
      default:
        return null;
    }
  };

  const publishDate = story.published_at
    ? new Date(story.published_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : new Date(story.updated_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });

  return (
    <div className="flex items-center justify-between rounded-lg bg-white p-4 shadow-sm">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3">
          {getStatusBadge(story.status)}
          <h4 className="font-medium text-ink truncate">{story.title}</h4>
        </div>
        <div className="mt-1 flex items-center gap-4 text-xs text-ink-soft">
          <span>{publishDate}</span>
          {story.status === "published" && (
            <>
              <span>·</span>
              <span>{story.views || 0} views</span>
            </>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 ml-4">
        <Link
          href={`/stories/write?draft=${story.id}`}
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-sand-light"
        >
          Edit
        </Link>
        {story.status === "published" && (
          <Link
            href={`/stories/${story.slug}`}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-kerala-green transition-colors hover:bg-kerala-green/10"
            target="_blank"
          >
            View
          </Link>
        )}
        <button
          onClick={onDelete}
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-spice transition-colors hover:bg-spice/10"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
