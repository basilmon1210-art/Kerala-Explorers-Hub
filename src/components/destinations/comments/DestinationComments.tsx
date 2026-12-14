"use client";

import { hasSessionHint } from "@/lib/auth/hint";
import { useRef,useState, useEffect, useCallback } from "react";
import type { Comment } from "@/types/entities";
import { fetchDestinationComments } from "@/services/commentService";
import CommentComposer from "./CommentComposer";
import CommentList from "./CommentList";

interface DestinationCommentsProps {
  destinationId: string;
}

export default function DestinationComments({ destinationId }: DestinationCommentsProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [sort, setSort] = useState<"newest" | "top">("newest");
  const cursor=useRef<string|undefined>(undefined);const [page, setPage] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [user, setUser] = useState<{
    id: string;
    email?: string | null;
    full_name?: string | null;
    avatar_url?: string | null;
  } | null>(null);
  // Tracks whether the auth check has resolved, so the initial comment load
  // waits for it instead of firing once as an anonymous visitor and firing
  // again the instant the signed-in user shows up (a real double-fetch bug —
  // every page load re-queried the server twice for a signed-in visitor).
  const [authChecked, setAuthChecked] = useState(false);

  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);

  // Who is signed in? The server answers (display only — every write is
  // re-verified server-side by /api/comments).
  useEffect(() => {
    let cancelled = false;
    if (!hasSessionHint()) {
      setUser(null);
      setAuthChecked(true);
      return;
    }
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then(({ user: u }: { user: { id: string; email: string | null; full_name: string | null } | null }) => {
        if (cancelled) return;
        setUser(u ? { id: u.id, email: u.email, full_name: u.full_name || u.email, avatar_url: null } : null);
      })
      .catch(() => !cancelled && setUser(null))
      .finally(() => !cancelled && setAuthChecked(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch comments
  const loadComments = useCallback(
    async (reset = false) => {
      if (reset) {
        setIsLoading(true);
        setPage(1);
      } else {
        setIsLoadingMore(true);
      }

      const currentPage = reset ? 1 : page;
      const { comments: newComments,nextCursor, totalCount: count, error } = await fetchDestinationComments({
        destinationId,
        sort,
        cursor:reset?undefined:cursor.current,page: currentPage,
        limit: 10,
        currentUserId: user?.id,
      });

      if(!error)cursor.current=nextCursor; if (reset) {
        setComments(newComments);
      } else {
        setComments((prev) => [...prev, ...newComments]);
      }

      setTotalCount(count);
      setLoadError(error ?? null);
      setIsLoading(false);
      setIsLoadingMore(false);
    },
    [destinationId, sort, page, user?.id]
  );

  // Wait for the auth check to finish before the very first load, so a
  // signed-in visitor triggers exactly one fetch instead of two.
  useEffect(() => {
    if (!authChecked) return;
    loadComments(true);
  }, [authChecked, sort, user?.id]);

  function handleSortChange(newSort: "newest" | "top") {
    if (newSort === sort) return;
    setSort(newSort);
  }

  function handleLoadMore() {
    setPage((prev) => prev + 1);
  }

  useEffect(() => {
    if (page > 1) {
      loadComments(false);
    }
  }, [page]);

  function handleCommentPosted(newComment: Comment) {
    setComments((prev) => [newComment, ...prev]);
    setTotalCount((prev) => prev + 1);
  }

  function handleCommentDeleted(deletedCommentId: string) {
    setComments((prev) => prev.filter((c) => c.id !== deletedCommentId));
    setTotalCount((prev) => Math.max(0, prev - 1));
  }

  return (
    <section className="mt-16 border-t border-sand-light pt-10">
      {/* Auth Prompt Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-coffee/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-sand-light text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sand-light text-kerala-green">
              🔒
            </div>
            <h3 className="mt-3 font-display text-lg font-bold text-kerala-green">Sign In Required</h3>
            <p className="mt-2 text-xs text-ink-soft">
              Please sign in to comment, reply, like, or report on destinations.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                onClick={() => setShowAuthModal(false)}
                className="rounded-full px-4 py-2 text-xs font-semibold text-ink-soft hover:bg-sand-light transition-colors"
              >
                Cancel
              </button>
              <a
                href={`/login?redirect=${encodeURIComponent(typeof window !== "undefined" ? window.location.pathname : "")}`}
                className="rounded-full bg-kerala-green px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-kerala-green-light"
              >
                Sign In
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Header with Comment Count & Sort Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-2xl font-bold text-kerala-green">
            Comments
          </h2>
          <span className="rounded-full bg-sand-light px-3 py-0.5 text-xs font-bold text-kerala-green">
            {totalCount}
          </span>
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-1 rounded-full bg-sand-light/60 p-1 border border-sand-light text-xs font-semibold">
          <button
            onClick={() => handleSortChange("newest")}
            className={`rounded-full px-3 py-1 transition-colors ${
              sort === "newest"
                ? "bg-kerala-green text-white shadow-xs"
                : "text-ink-soft hover:text-ink"
            }`}
          >
            Newest
          </button>
          <button
            onClick={() => handleSortChange("top")}
            className={`rounded-full px-3 py-1 transition-colors ${
              sort === "top"
                ? "bg-kerala-green text-white shadow-xs"
                : "text-ink-soft hover:text-ink"
            }`}
          >
            Top
          </button>
        </div>
      </div>

      {/* Main Comment Composer */}
      <CommentComposer
        destinationId={destinationId}
        user={user}
        onRequireAuth={() => setShowAuthModal(true)}
        onCommentPosted={handleCommentPosted}
      />

      {/* Comments List / Loading / Error */}
      {isLoading ? (
        <div className="space-y-4 py-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3 animate-pulse">
              <div className="h-9 w-9 rounded-full bg-sand-light/80" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-32 rounded bg-sand-light/80" />
                <div className="h-4 w-3/4 rounded bg-sand-light/60" />
              </div>
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div className="my-8 rounded-2xl border border-dashed border-spice/40 bg-spice/5 p-8 text-center">
          <p className="font-display text-base font-semibold text-spice-dark">
            Couldn&apos;t load comments
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            {loadError} If this keeps happening, check that the comment-system
            database migration has been applied.
          </p>
          <button
            onClick={() => loadComments(true)}
            className="mt-4 rounded-full bg-spice px-5 py-2 text-xs font-semibold text-white hover:bg-spice-dark"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <CommentList
            comments={comments}
            destinationId={destinationId}
            currentUserId={user?.id || null}
            onRequireAuth={() => setShowAuthModal(true)}
            onCommentDeleted={handleCommentDeleted}
          />

          {/* Load More Button */}
          {comments.length < totalCount && (
            <div className="mt-8 text-center">
              <button
                onClick={handleLoadMore}
                disabled={isLoadingMore}
                className="rounded-full bg-sand-light px-6 py-2.5 text-xs font-semibold text-kerala-green transition-colors hover:bg-sand-light/80 disabled:opacity-50"
              >
                {isLoadingMore ? "Loading..." : "Load More Comments"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
