import LoadingSkeleton from "@/components/common/LoadingSkeleton";

export default function SearchLoading() {
  return (
    <div>
      <LoadingSkeleton variant="hero" />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="mx-auto h-12 max-w-xl animate-pulse rounded-full bg-sand-light/60" />
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <LoadingSkeleton count={4} variant="grid" />
        </div>
      </div>
    </div>
  );
}
