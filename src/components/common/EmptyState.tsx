import Link from "next/link";

interface EmptyStateProps {
  title: string;
  message?: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export default function EmptyState({
  title,
  message,
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  return (
    <div
      role="status"
      className="animate-fade-in rounded-2xl border border-dashed border-sand bg-sand-light/40 p-8 text-center sm:p-12"
    >
      <h3 className="font-display text-lg font-semibold text-kerala-green">{title}</h3>
      {message && <p className="mt-2 text-sm text-ink-soft">{message}</p>}
      {actionLabel && (
        <div className="mt-6">
          {actionHref ? (
            <Link
              href={actionHref}
              className="inline-flex items-center gap-2 rounded-full bg-kerala-green px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kerala-green"
            >
              {actionLabel}
            </Link>
          ) : onAction ? (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center gap-2 rounded-full bg-kerala-green px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kerala-green"
            >
              {actionLabel}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

