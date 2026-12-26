"use client";

import { useState } from "react";
import { submitSuggestionAction } from "@/app/actions/user";
import type { SuggestionType } from "@/types/entities";

interface SuggestionFormProps {
  suggestionType: SuggestionType;
  entityId?: string;
  entityType?: string;
  className?: string;
  actionLabel?: string;
}

export default function SuggestionForm({
  suggestionType,
  entityId,
  entityType,
  actionLabel,
  className = "",
}: SuggestionFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [additionalData, setAdditionalData] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setMessage(null);

    try {
      let data: Record<string, unknown> = {};
      if (additionalData) {
        try {
          data = JSON.parse(additionalData);
        } catch {
          setMessage({ type: "error", text: "Invalid JSON in additional data" });
          setIsSubmitting(false);
          return;
        }
      }

      if (entityId) {
        data.entity_id = entityId;
        data.entity_type = entityType;
      }

      const result = await submitSuggestionAction({ suggestionType, title, description, data });
      if (result.error) {
        setMessage({ type: "error", text: result.error });
        setIsSubmitting(false);
        return;
      }

      setMessage({ type: "success", text: "Suggestion submitted successfully!" });
      setTitle("");
      setDescription("");
      setAdditionalData("");
      setTimeout(() => setIsOpen(false), 2000);
    } catch (error) {
      console.error("Error submitting suggestion:", error);
      setMessage({ type: "error", text: "Failed to submit suggestion. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getTypeLabel = (type: SuggestionType) => {
    const labels: Record<SuggestionType, string> = {
      category: "Category",
      subcategory: "Subcategory",
      destination: "Destination",
      food: "Food",
      festival: "Festival",
      other: "Other",
    };
    return labels[type] || type;
  };

  return (
    <div className={className}>
      {!isOpen ? (
        <button
          onClick={() => setIsOpen(true)}
          className="rounded-lg border border-kerala-green/30 bg-kerala-green/10 px-4 py-2 text-sm font-medium text-kerala-green transition-colors hover:bg-kerala-green/20"
        >
          {actionLabel ?? `Suggest ${getTypeLabel(suggestionType)}`}
        </button>
      ) : (
        <div className="rounded-xl border border-ink/10 bg-white p-4 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-ink">
              {actionLabel ?? `Suggest ${getTypeLabel(suggestionType)}`}
            </h3>
            <button
              onClick={() => setIsOpen(false)}
              className="text-ink-soft transition-colors hover:text-ink"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Title *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Brief title for your suggestion"
                className="w-full rounded-lg border border-ink/10 bg-canvas px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-soft/60 focus:border-kerala-green focus:ring-1 focus:ring-kerala-green"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Description *
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                rows={4}
                placeholder="Describe your suggestion in detail..."
                className="w-full rounded-lg border border-ink/10 bg-canvas px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-soft/60 focus:border-kerala-green focus:ring-1 focus:ring-kerala-green resize-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Additional Data (JSON, optional)
              </label>
              <textarea
                value={additionalData}
                onChange={(e) => setAdditionalData(e.target.value)}
                rows={3}
                placeholder='{"key": "value"} - For structured data'
                className="w-full rounded-lg border border-ink/10 bg-canvas px-3 py-2 text-sm text-ink outline-none placeholder:text-ink-soft/60 focus:border-kerala-green focus:ring-1 focus:ring-kerala-green resize-none font-mono text-xs"
              />
            </div>

            {message && (
              <div
                className={`rounded-lg px-3 py-2 text-sm ${
                  message.type === "success"
                    ? "bg-green-50 text-green-700 border border-green-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {message.text}
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-kerala-green px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-kerala-green-light disabled:opacity-50"
              >
                {isSubmitting ? "Submitting..." : "Submit Suggestion"}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg border border-ink/10 px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-ink/5"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
