"use client";

import { useState, useRef, useEffect } from "react";
import { postComment } from "@/services/commentService";
import type { Comment } from "@/types/entities";

interface ReplyComposerProps {
  destinationId: string;
  parentCommentId: string;
  parentAuthorName: string;
  onReplySuccess: (newReply: Comment) => void;
  onCancel: () => void;
}

export default function ReplyComposer({
  destinationId,
  parentCommentId,
  parentAuthorName,
  onReplySuccess,
  onCancel,
}: ReplyComposerProps) {
  const [text, setText] = useState("");
  const [isPosting, setIsPosting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || isPosting) return;

    setIsPosting(true);
    setErrorMessage(null);

    const { comment, error } = await postComment({
      destinationId,
      commentText: text,
      parentCommentId,
    });

    setIsPosting(false);

    if (error || !comment) {
      setErrorMessage(error || "Failed to post reply.");
      return;
    }

    setText("");
    onReplySuccess(comment);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 rounded-2xl bg-sand-light/40 p-3 border border-sand-light">
      <div className="flex items-center justify-between text-xs font-semibold text-kerala-green mb-2">
        <span>Replying to <span className="underline">@{parentAuthorName}</span></span>
        <button
          type="button"
          onClick={onCancel}
          className="text-ink-soft hover:text-ink transition-colors"
        >
          Cancel
        </button>
      </div>

      {errorMessage && (
        <div className="mb-2 rounded-lg bg-spice/10 p-2 text-xs font-semibold text-spice">
          {errorMessage}
        </div>
      )}

      <textarea
        ref={textareaRef}
        rows={2}
        maxLength={500}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`Add a reply...`}
        className="w-full rounded-xl border border-sand-light bg-white p-2.5 text-xs text-ink placeholder:text-ink-soft/60 focus:border-kerala-green focus:outline-none"
      />

      <div className="mt-2 flex items-center justify-between">
        <span className="text-[10px] text-ink-soft/70">
          {500 - text.length} characters left
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isPosting}
            className="rounded-full px-3 py-1 text-xs font-semibold text-ink-soft hover:bg-sand-light transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!text.trim() || isPosting}
            className="rounded-full bg-kerala-green px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-kerala-green-light disabled:opacity-50"
          >
            {isPosting ? "Posting..." : "Reply"}
          </button>
        </div>
      </div>
    </form>
  );
}
