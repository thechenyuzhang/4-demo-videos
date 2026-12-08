import { MasonrySkeleton } from "@/components/feed/masonry";

export default function Loading() {
  return (
    <div className="pt-6">
      <div className="skeleton-shimmer mb-6 h-10 w-64 rounded-full" />
      <MasonrySkeleton />
    </div>
  );
}
