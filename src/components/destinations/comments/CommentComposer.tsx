"use client";

import { useState } from "react";
import { postComment } from "@/services/commentService";
import type { Comment } from "@/types/entities";

interface CommentComposerProps {
  destinationId: string;
  user: { id: string; email?: string | null; full_name?: string | null; avatar_url?: string | null } | null;
  onRequireAuth: () => void;
  onCommentPosted: (newComment: Comment) => void;
}

export default function CommentComposer({
  destinationId,
  user,
  onRequireAuth,
  onCommentPosted,
}: CommentComposerProps) {
  const [text, setText] = useState("");
  const [isPosting, setIsPosting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed || isPosting) return;

    setIsPosting(true);
    setErrorMessage(null);

    const { comment, error } = await postComment({
      destinationId,
      commentText: trimmed,
    });

    setIsPosting(false);

    if (error || !comment) {
      setErrorMessage(error || "Failed to post comment.");
      return;
    }

    setText("");
    onCommentPosted(comment);
  }

  const avatarUrl = user?.avatar_url || null;
  const initialLetter = user?.full_name?.charAt(0) || user?.email?.charAt(0) || "U";

  return (
    <form onSubmit={handleSubmit} className="mb-6 rounded-2xl bg-white p-4 shadow-sm border border-sand-light">
      <div className="flex gap-3">
        {/* User avatar */}
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sand-light text-kerala-green font-bold text-sm">
          {avatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={avatarUrl} alt="User avatar" className="h-full w-full object-cover" />
          ) : (
            <span>{initialLetter.toUpperCase()}</span>
          )}
        </div>

        {/* Textarea area */}
        <div className="flex-1">
          {errorMessage && (
            <div className="mb-2 rounded-lg bg-spice/10 p-2.5 text-xs font-semibold text-spice">
              {errorMessage}
            </div>
          )}

          <textarea
            rows={3}
            maxLength={1000}
            value={text}
            onFocus={() => {
              if (!user) onRequireAuth();
            }}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              user
                ? "Share your thoughts about this destination..."
                : "Sign in to join the conversation and share your experience..."
            }
            className="w-full rounded-xl border border-sand-light bg-canvas p-3 text-sm text-ink placeholder:text-ink-soft/60 focus:border-kerala-green focus:bg-white focus:outline-none transition-colors"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-ink-soft/70">
              {1000 - text.length} characters left
            </span>

            {user ? (
              <button
                type="submit"
                disabled={!text.trim() || isPosting}
                className="rounded-full bg-kerala-green px-6 py-2 text-xs font-semibold text-white transition-all hover:bg-kerala-green-light disabled:opacity-50"
              >
                {isPosting ? "Posting..." : "Post Comment"}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireAuth}
                className="rounded-full bg-spice px-6 py-2 text-xs font-semibold text-white transition-colors hover:bg-spice-dark"
              >
                Sign In to Comment
              </button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
