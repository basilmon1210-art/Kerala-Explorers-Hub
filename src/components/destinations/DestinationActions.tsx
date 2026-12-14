"use client";

import { useEffect, useState } from "react";

interface DestinationActionsProps {
  destinationId: string;
  destinationName: string;
  destinationSlug: string;
}

const SAVED_STORAGE_KEY = "kerala_saved_places";

export default function DestinationActions({
  destinationId,
  destinationName,
}: DestinationActionsProps) {
  const [isSaved, setIsSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const saved: string[] = JSON.parse(localStorage.getItem(SAVED_STORAGE_KEY) || "[]");
      setIsSaved(saved.includes(destinationId));
    } catch {
      // Local storage unreadable
    }
  }, [destinationId]);

  const toggleSave = () => {
    try {
      const saved: string[] = JSON.parse(localStorage.getItem(SAVED_STORAGE_KEY) || "[]");
      let updated: string[];
      if (saved.includes(destinationId)) {
        updated = saved.filter((id) => id !== destinationId);
        setIsSaved(false);
      } else {
        updated = [...saved, destinationId];
        setIsSaved(true);
      }
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Local storage unwriteable
    }
  };

  const handleShare = async () => {
    const shareData = {
      title: destinationName,
      text: `Explore ${destinationName} on Kerala Explorer Hub!`,
      url: window.location.href,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // User cancelled share
      }
    }

    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard write failed
    }
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={toggleSave}
        aria-label={isSaved ? "Remove from saved places" : "Save destination"}
        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
          isSaved
            ? "bg-spice text-white"
            : "bg-white/10 text-sand hover:bg-white/20"
        }`}
      >
        <span>{isSaved ? "♥ Saved" : "♡ Save"}</span>
      </button>

      <button
        type="button"
        onClick={handleShare}
        aria-label="Share destination"
        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-sand transition-colors hover:bg-white/20"
      >
        <span>{copied ? "✓ Copied!" : "↗ Share"}</span>
      </button>
    </div>
  );
}
