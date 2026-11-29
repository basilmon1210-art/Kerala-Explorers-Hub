"use client";

import UserBadges from "@/components/common/UserBadges";
import { useState } from "react";
import type { Comment } from "@/types/entities";
import {
  isWithinEditWindow,
  toggleCommentLike,
  updateCommentText,
  deleteCommentItem,
} from "@/services/commentService";
import CommentMenu from "./CommentMenu";
import ReplyComposer from "./ReplyComposer";
import CommentReplies from "./CommentReplies";
import ReportCommentModal from "./ReportCommentModal";

interface CommentItemProps {
  comment: Comment;
  destinationId: string;
  currentUserId: string | null;
  onRequireAuth: () => void;
  onReplyAdded?: (newReply: Comment) => void;
  onCommentDeleted: (deletedCommentId: string) => void;
  isReply?: boolean;
}

/**
 * Format timestamp to a relative or local date-time string.
 */
function formatCommentDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) return "Just now";
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} min ago`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} h ago`;
  if (diffInSeconds < 172800) return "Yesterday";

  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export default function CommentItem({
  comment,
  destinationId,
  currentUserId,
  onRequireAuth,
  onReplyAdded,
  onCommentDeleted,
  isReply = false,
}: CommentItemProps) {
  const [currentComment, setCurrentComment] = useState<Comment>(comment);
  const [isReplying, setIsReplying] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(comment.comment);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isOwner = !!currentUserId && currentUserId === currentComment.user_id;
  const canModify = isOwner && isWithinEditWindow(currentComment.created_at);

  const authorName =
    currentComment.profile?.full_name ||
    currentComment.profile?.username ||
    "Traveller";
  const avatarUrl = currentComment.profile?.avatar_url || null;
  const initialLetter = authorName.charAt(0).toUpperCase();

  // Handle Like Toggle
  async function handleToggleLike() {
    if (!currentUserId) {
      onRequireAuth();
      return;
    }

    // Optimistic Update
    const prevLiked = currentComment.user_has_liked ?? false;
    const prevCount = currentComment.likes_count ?? 0;
    setCurrentComment((prev) => ({
      ...prev,
      user_has_liked: !prevLiked,
      likes_count: prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1,
    }));

    const { userHasLiked, newCount, error } = await toggleCommentLike(currentComment.id);

    if (error) {
      // Rollback
      setCurrentComment((prev) => ({
        ...prev,
        user_has_liked: prevLiked,
        likes_count: prevCount,
      }));
    } else {
      setCurrentComment((prev) => ({
        ...prev,
        user_has_liked: userHasLiked,
        likes_count: newCount,
      }));
    }
  }

  // Handle Save Edit
  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editText.trim() || isSavingEdit) return;

    setIsSavingEdit(true);
    setErrorMessage(null);

    const { success, error } = await updateCommentText({
      commentId: currentComment.id,
      newText: editText,
    });

    setIsSavingEdit(false);

    if (!success) {
      setErrorMessage(error || "Failed to update comment.");
      return;
    }

    setCurrentComment((prev) => ({
      ...prev,
      comment: editText.trim(),
      edited_at: new Date().toISOString(),
    }));
    setIsEditing(false);
  }

  // Handle Confirm Delete
  async function handleConfirmDelete() {
    setIsDeleting(true);
    const { success, error } = await deleteCommentItem(currentComment.id);
    setIsDeleting(false);
    setShowDeleteConfirm(false);

    if (!success) {
      setErrorMessage(error || "Failed to delete comment.");
      return;
    }

    // Immediately remove from UI and trigger cascade count updates
    onCommentDeleted(currentComment.id);
  }

  function handleChildReplyAdded(newReply: Comment) {
    setCurrentComment((prev) => ({
      ...prev,
      replies_count: (prev.replies_count ?? 0) + 1,
    }));
    onReplyAdded?.(newReply);
  }

  function handleRepliesCountChange(delta: number) {
    setCurrentComment((prev) => ({
      ...prev,
      replies_count: Math.max(0, (prev.replies_count ?? 0) + delta),
    }));
  }

  return (
    <div className={`group relative py-3 transition-colors ${isReply ? "py-2" : "border-b border-sand-light/60"}`}>
      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-coffee/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-sand-light">
            <h4 className="font-display text-base font-bold text-kerala-green">Delete Comment?</h4>
            <p className="mt-2 text-xs text-ink-soft">
              {isReply
                ? "Deleting this reply will also remove any replies underneath it."
                : "Deleting this comment will permanently remove it and all of its replies."}
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
                className="rounded-full px-4 py-1.5 text-xs font-semibold text-ink-soft hover:bg-sand-light transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="rounded-full bg-spice px-5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-spice-dark disabled:opacity-50"
              >
                {isDeleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      <ReportCommentModal
        commentId={currentComment.id}
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
      />

      <div className="flex gap-3">
        {/* Avatar */}
        <div className={`shrink-0 overflow-hidden rounded-full bg-sand-light text-kerala-green font-bold flex items-center justify-center ${isReply ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm"}`}>
          {avatarUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={avatarUrl} alt={authorName} className="h-full w-full object-cover" />
          ) : (
            <span>{initialLetter}</span>
          )}
        </div>

        {/* Content column */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-ink">{authorName}</span>
              <UserBadges badges={currentComment.profile?.badges} max={2} />
              <span className="text-[11px] text-ink-soft/70">
                {formatCommentDate(currentComment.created_at)}
              </span>
              {currentComment.edited_at && (
                <span className="text-[10px] font-medium text-ink-soft/60 italic">
                  • Edited
                </span>
              )}
            </div>

            {/* Actions menu (⋮) */}
            <CommentMenu
              isOwner={isOwner}
              canModify={canModify}
              onEdit={() => setIsEditing(true)}
              onDelete={() => setShowDeleteConfirm(true)}
              onReport={() => {
                if (!currentUserId) onRequireAuth();
                else setShowReportModal(true);
              }}
            />
          </div>

          {errorMessage && (
            <div className="mt-1.5 rounded-lg bg-spice/10 p-2 text-xs font-semibold text-spice">
              {errorMessage}
            </div>
          )}

          {/* Comment text or Edit textarea */}
          {isEditing ? (
            <form onSubmit={handleSaveEdit} className="mt-2">
              <textarea
                rows={2}
                maxLength={1000}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="w-full rounded-xl border border-kerala-green bg-white p-2.5 text-xs text-ink focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  disabled={isSavingEdit}
                  className="rounded-full px-3 py-1 text-xs font-semibold text-ink-soft hover:bg-sand-light transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!editText.trim() || isSavingEdit}
                  className="rounded-full bg-kerala-green px-4 py-1 text-xs font-semibold text-white transition-colors hover:bg-kerala-green-light disabled:opacity-50"
                >
                  {isSavingEdit ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          ) : (
            <p className="mt-1 text-xs text-ink leading-relaxed break-words sm:text-sm">
              {currentComment.comment}
            </p>
          )}

          {/* Action Row: Like, Reply */}
          {!isEditing && (
            <div className="mt-2 flex items-center gap-4 text-xs font-medium text-ink-soft">
              {/* Like Button */}
              <button
                onClick={handleToggleLike}
                className={`flex items-center gap-1.5 transition-colors ${
                  currentComment.user_has_liked ? "text-spice" : "hover:text-ink"
                }`}
                aria-label="Like comment"
              >
                <svg
                  className="h-4 w-4 transition-transform active:scale-125"
                  fill={currentComment.user_has_liked ? "currentColor" : "none"}
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                  />
                </svg>
                <span>{currentComment.likes_count ?? 0}</span>
              </button>

              {/* Reply Button */}
              <button
                onClick={() => {
                  if (!currentUserId) onRequireAuth();
                  else setIsReplying(!isReplying);
                }}
                className="hover:text-kerala-green transition-colors"
              >
                Reply
              </button>
            </div>
          )}

          {/* Reply Composer */}
          {isReplying && (
            <ReplyComposer
              destinationId={destinationId}
              parentCommentId={currentComment.id}
              parentAuthorName={authorName}
              onReplySuccess={(newReply) => {
                setIsReplying(false);
                handleChildReplyAdded(newReply);
              }}
              onCancel={() => setIsReplying(false)}
            />
          )}

          {/* Child replies list */}
          <CommentReplies
            destinationId={destinationId}
            parentCommentId={currentComment.id}
            repliesCount={currentComment.replies_count ?? 0}
            currentUserId={currentUserId}
            onRequireAuth={onRequireAuth}
            onRepliesCountChange={handleRepliesCountChange}
          />
        </div>
      </div>
    </div>
  );
}
