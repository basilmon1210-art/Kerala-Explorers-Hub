"use client";

import { useState, useEffect } from "react";
import type { Comment } from "@/types/entities";
import { fetchCommentReplies } from "@/services/commentService";
import CommentItem from "./CommentItem";

interface CommentRepliesProps {
  destinationId: string;
  parentCommentId: string;
  repliesCount: number;
  currentUserId: string | null;
  onRequireAuth: () => void;
  onRepliesCountChange: (delta: number) => void;
}

export default function CommentReplies({
  destinationId,
  parentCommentId,
  repliesCount,
  currentUserId,
  onRequireAuth,
  onRepliesCountChange,
}: CommentRepliesProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [replies, setReplies] = useState<Comment[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isExpanded && replies.length === 0) {
      loadReplies();
    }
  }, [isExpanded]);

  async function loadReplies() {
    setIsLoading(true);
    const data = await fetchCommentReplies({
      parentCommentId,
      currentUserId,
    });
    setReplies(data);
    setIsLoading(false);
  }

  function handleReplyAdded(newReply: Comment) {
    setReplies((prev) => [...prev, newReply]);
    onRepliesCountChange(1);
    if (!isExpanded) setIsExpanded(true);
  }

  function handleReplyDeleted(deletedReplyId: string) {
    // Find how many items (this reply + nested replies) were removed
    setReplies((prev) => {
      const removedCount = prev.filter(
        (r) => r.id === deletedReplyId || r.parent_comment_id === deletedReplyId
      ).length;
      onRepliesCountChange(-Math.max(1, removedCount));
      return prev.filter((r) => r.id !== deletedReplyId && r.parent_comment_id !== deletedReplyId);
    });
  }

  if (repliesCount <= 0 && replies.length === 0) return null;

  return (
    <div className="mt-2">
      {!isExpanded ? (
        <button
          onClick={() => setIsExpanded(true)}
          className="flex items-center gap-1.5 text-xs font-semibold text-kerala-green hover:underline focus:outline-none"
        >
          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
          View {repliesCount || replies.length} {repliesCount === 1 ? "reply" : "replies"}
        </button>
      ) : (
        <div>
          <button
            onClick={() => setIsExpanded(false)}
            className="flex items-center gap-1.5 text-xs font-semibold text-kerala-green hover:underline focus:outline-none mb-3"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
            </svg>
            Hide replies
          </button>

          {isLoading ? (
            <div className="py-2 text-xs text-ink-soft/70 animate-pulse">Loading replies...</div>
          ) : (
            <div className="space-y-3 pl-3 border-l-2 border-sand-light/70 sm:pl-4">
              {replies.map((reply) => (
                <CommentItem
                  key={reply.id}
                  comment={reply}
                  destinationId={destinationId}
                  currentUserId={currentUserId}
                  onRequireAuth={onRequireAuth}
                  onReplyAdded={handleReplyAdded}
                  onCommentDeleted={handleReplyDeleted}
                  isReply
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
