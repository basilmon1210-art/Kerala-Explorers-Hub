"use client";

import type { ReactNode } from "react";

/**
 * Submit button that asks for confirmation first.
 *
 * Server Components can't pass onClick handlers, which crashed the Users and
 * Admins pages ("Event handlers cannot be passed to Client Component props").
 * This tiny client component holds the handler instead.
 */
export default function ConfirmButton({
  message,
  className,
  children,
}: {
  message: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
