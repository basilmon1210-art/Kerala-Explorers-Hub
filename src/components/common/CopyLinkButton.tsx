"use client";

import { useState } from "react";

/** "Copy link" for the story page. A Server Component cannot carry an onClick, so the handler lives here. */
export default function CopyLinkButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      aria-label={done ? "Link copied" : "Copy link"}
      onClick={() => {
        void navigator.clipboard?.writeText(window.location.href).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        });
      }}
    >
      {children}
    </button>
  );
}
