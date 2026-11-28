"use client";

import type { Comment } from "@/types/entities";
import CommentItem from "./CommentItem";

interface CommentListProps {
  comments: Comment[];
  destinationId: string;
  currentUserId: string | null;
  onRequireAuth: () => void;
  onCommentDeleted: (deletedCommentId: string) => void;
}

export default function CommentList({
  comments,
  destinationId,
  currentUserId,
  onRequireAuth,
  onCommentDeleted,
}: CommentListProps) {
  if (comments.length === 0) {
    return (
      <div className="my-8 rounded-2xl bg-sand-light/30 p-8 text-center border border-dashed border-sand-light">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sand-light text-kerala-green">
          💬
        </div>
        <h4 className="mt-3 font-display text-base font-semibold text-kerala-green">
          No comments yet
        </h4>
        <p className="mt-1 text-xs text-ink-soft">
          Be the first to share your thoughts and experiences about this destination.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-sand-light/60">
      {comments.map((comment) => (
        <CommentItem
          key={comment.id}
          comment={comment}
          destinationId={destinationId}
          currentUserId={currentUserId}
          onRequireAuth={onRequireAuth}
          onCommentDeleted={onCommentDeleted}
        />
      ))}
    </div>
  );
}
