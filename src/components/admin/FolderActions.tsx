"use client";

/** Destructive menu item with a confirmation step (a Server Component cannot pass onClick). */
export function ConfirmDelete({ message, children }: { message: string; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-400 hover:bg-red-500/10"
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
