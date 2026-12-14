"use client";

import { useState } from "react";
import type { Comment } from "@/types/entities";
import { postComment, toggleCommentLike } from "@/services/commentService";

interface StoryCommentsProps {
  articleId: string;
  initialComments: Comment[];
  commentCount: number;
}

export default function StoryComments({ articleId, initialComments, commentCount }: StoryCommentsProps) {
  const [comments, setComments] = useState<Comment[]>(initialComments);
  const [newComment, setNewComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    setIsSubmitting(true);
    setSubmitError(null);

    const result = await postComment({
      articleId: articleId,
      commentText: newComment,
    });

    if (result.error) {
      setSubmitError(result.error);
    } else if (result.comment) {
      setComments([result.comment, ...comments]);
      setNewComment("");
    }

    setIsSubmitting(false);
  };

  const handleLike = async (commentId: string) => {
    const result = await toggleCommentLike(commentId);
    if (!result.error) {
      setComments(comments.map(c => 
        c.id === commentId 
          ? { 
              ...c, 
              likes_count: result.newCount,
              user_has_liked: result.userHasLiked 
            }
          : c
      ));
    }
  };

  return (
    <div>
      <h2 className="font-display text-2xl font-semibold text-ink">
        Comments ({commentCount})
      </h2>

      {/* Comment Form */}
      <form onSubmit={handleSubmit} className="mt-6">
        <textarea
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          placeholder="Share your thoughts..."
          className="w-full rounded-lg border border-ink/15 bg-white px-4 py-3 text-sm outline-none placeholder:text-ink-soft/50 focus:border-kerala-green min-h-[100px]"
          disabled={isSubmitting}
        />
        {submitError && (
          <p className="mt-2 text-sm text-spice">{submitError}</p>
        )}
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            disabled={isSubmitting || !newComment.trim()}
            className="rounded-full bg-kerala-green px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "Posting..." : "Post Comment"}
          </button>
        </div>
      </form>

      {/* Comments List */}
      <div className="mt-8 space-y-6">
        {comments.length === 0 ? (
          <p className="text-center text-sm text-ink-soft">
            No comments yet. Be the first to share your thoughts!
          </p>
        ) : (
          comments.map((comment) => (
            <div key={comment.id} className="rounded-lg bg-white p-4 shadow-sm">
              <div className="flex items-start gap-3">
                {comment.profile?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={comment.profile.avatar_url}
                    alt={comment.profile.full_name || "User"}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-sand" />
                )}
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-ink">
                      {comment.profile?.full_name || "Anonymous"}
                    </span>
                    <span className="text-xs text-ink-soft">
                      {new Date(comment.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">{comment.comment}</p>
                  <div className="mt-2 flex items-center gap-4">
                    <button
                      onClick={() => handleLike(comment.id)}
                      className={`flex items-center gap-1 text-xs ${
                        comment.user_has_liked ? "text-spice" : "text-ink-soft hover:text-kerala-green"
                      }`}
                    >
                      <svg className="h-4 w-4" fill={comment.user_has_liked ? "currentColor" : "none"} viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                      </svg>
                      {comment.likes_count || 0}
                    </button>
                    <span className="text-xs text-ink-soft">
                      {comment.replies_count || 0} replies
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
