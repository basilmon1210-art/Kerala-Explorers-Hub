import LoadingSkeleton from "@/components/common/LoadingSkeleton";

export default function DestinationDetailLoading() {
  return (
    <div>
      <LoadingSkeleton variant="hero" />
      <LoadingSkeleton variant="detail" />
    </div>
  );
}
