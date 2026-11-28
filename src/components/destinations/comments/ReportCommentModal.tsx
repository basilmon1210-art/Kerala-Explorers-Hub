"use client";

import { useState } from "react";
import type { CommentReportReason } from "@/types/entities";
import { reportCommentItem } from "@/services/commentService";

interface ReportCommentModalProps {
  commentId: string;
  isOpen: boolean;
  onClose: () => void;
  onReported?: () => void;
}

const REPORT_REASONS: { value: CommentReportReason; label: string; description: string }[] = [
  {
    value: "spam",
    label: "Spam",
    description: "Repeated, misleading, or promotional content.",
  },
  {
    value: "harassment",
    label: "Harassment or Bullying",
    description: "Targeting individuals with insults or threats.",
  },
  {
    value: "hate_speech",
    label: "Hate or Abusive Content",
    description: "Slurs, hate speech, or offensive material.",
  },
  {
    value: "inappropriate",
    label: "Inappropriate Content",
    description: "Sexually explicit or violent material.",
  },
  {
    value: "misinformation",
    label: "Misinformation",
    description: "False or inaccurate information about the destination.",
  },
  {
    value: "scam",
    label: "Scam or Fraud",
    description: "Deceptive links or fraudulent offers.",
  },
  {
    value: "other",
    label: "Other Issue",
    description: "Any other violation of community guidelines.",
  },
];

export default function ReportCommentModal({
  commentId,
  isOpen,
  onClose,
  onReported,
}: ReportCommentModalProps) {
  const [selectedReason, setSelectedReason] = useState<CommentReportReason>("spam");
  const [details, setDetails] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const { success, error } = await reportCommentItem({
      commentId,
      reason: selectedReason,
      details,
    });

    setIsSubmitting(false);

    if (error) {
      setErrorMessage(error);
      return;
    }

    setSuccessMessage("Thank you. The report has been submitted to moderators.");
    setTimeout(() => {
      onReported?.();
      onClose();
    }, 1500);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-coffee/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl transition-all border border-sand-light">
        <div className="flex items-center justify-between border-b border-sand-light pb-4">
          <div className="flex items-center gap-2">
            <svg
              className="h-5 w-5 text-spice"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <h3 className="font-display text-lg font-bold text-kerala-green">Report Comment</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-ink-soft hover:bg-sand-light hover:text-ink transition-colors"
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {successMessage ? (
          <div className="py-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-kerala-green/10 text-kerala-green">
              ✓
            </div>
            <p className="mt-3 font-semibold text-kerala-green">{successMessage}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <p className="text-xs text-ink-soft">
              Help us keep the community safe. Why are you reporting this comment?
            </p>

            {errorMessage && (
              <div className="rounded-lg bg-spice/10 p-3 text-xs font-semibold text-spice">
                {errorMessage}
              </div>
            )}

            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {REPORT_REASONS.map((r) => (
                <label
                  key={r.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                    selectedReason === r.value
                      ? "border-kerala-green bg-sand-light/50"
                      : "border-sand-light hover:bg-sand-light/30"
                  }`}
                >
                  <input
                    type="radio"
                    name="reason"
                    value={r.value}
                    checked={selectedReason === r.value}
                    onChange={() => setSelectedReason(r.value)}
                    className="mt-1 h-4 w-4 accent-kerala-green"
                  />
                  <div>
                    <div className="text-sm font-semibold text-ink">{r.label}</div>
                    <div className="text-xs text-ink-soft">{r.description}</div>
                  </div>
                </label>
              ))}
            </div>

            <div>
              <label htmlFor="details" className="block text-xs font-semibold text-ink-soft">
                Additional Details (Optional)
              </label>
              <textarea
                id="details"
                rows={2}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Provide extra context if helpful..."
                className="mt-1 w-full rounded-xl border border-sand-light bg-canvas p-2.5 text-xs text-ink placeholder:text-ink-soft/60 focus:border-kerala-green focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-sand-light">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-full px-4 py-2 text-xs font-semibold text-ink-soft hover:bg-sand-light transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-full bg-spice px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-spice-dark disabled:opacity-50"
              >
                {isSubmitting ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
