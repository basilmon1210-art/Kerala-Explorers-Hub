import LoadingSkeleton from "@/components/common/LoadingSkeleton";

export default function DestinationsLoading() {
  return (
    <div>
      <LoadingSkeleton variant="hero" />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="mb-8 h-20 animate-pulse rounded-2xl bg-sand-light/50" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <LoadingSkeleton count={8} variant="grid" />
        </div>
      </div>
    </div>
  );
}
