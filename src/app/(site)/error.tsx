"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Site Error Boundary caught exception:", error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <div className="rounded-full bg-sand-light p-4 text-spice">
        <svg
          className="h-10 w-10"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
      </div>

      <h1 className="mt-6 font-display text-2xl font-bold text-kerala-green sm:text-3xl">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        We encountered an unexpected error while loading this page. Please try again or return to the homepage.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full bg-kerala-green px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kerala-green"
        >
          Try Again
        </button>

        <Link
          href="/"
          className="rounded-full bg-sand-light px-6 py-2.5 text-sm font-semibold text-kerala-green transition-colors hover:bg-sand"
        >
          Go to Home
        </Link>
      </div>
    </div>
  );
}
