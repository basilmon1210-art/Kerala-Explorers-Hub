interface LoadingSkeletonProps {
  count?: number;
  tall?: boolean;
  variant?: "grid" | "hero" | "detail";
}

/** Skeleton loader for destinations, heroes, and detail views. */
export default function LoadingSkeleton({
  count = 8,
  tall = false,
  variant = "grid",
}: LoadingSkeletonProps) {
  if (variant === "hero") {
    return (
      <div
        aria-busy="true"
        aria-label="Loading hero header"
        className="relative h-72 w-full animate-pulse bg-sand-light/60"
      >
        <div className="mx-auto flex h-full max-w-4xl flex-col justify-end px-4 py-12 space-y-3">
          <div className="h-4 w-32 rounded bg-sand/60" />
          <div className="h-10 w-2/3 rounded bg-sand/80" />
          <div className="h-4 w-1/3 rounded bg-sand/50" />
        </div>
      </div>
    );
  }

  if (variant === "detail") {
    return (
      <div
        aria-busy="true"
        aria-label="Loading destination details"
        className="mx-auto max-w-4xl animate-pulse px-4 py-10 space-y-8"
      >
        <div className="space-y-3">
          <div className="h-4 w-full rounded bg-sand-light/60" />
          <div className="h-4 w-5/6 rounded bg-sand-light/60" />
          <div className="h-4 w-4/6 rounded bg-sand-light/60" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-card-beige shadow-card p-5" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-label="Loading items"
      className="contents"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={`animate-pulse rounded-2xl bg-card-beige shadow-card ${
            tall ? "aspect-[3/4]" : "aspect-[4/3]"
          }`}
        />
      ))}
    </div>
  );
}

