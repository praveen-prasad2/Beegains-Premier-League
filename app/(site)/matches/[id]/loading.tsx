import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="container-page space-y-6 py-10 sm:py-14" aria-busy="true" aria-label="Loading scorecard">
      <Skeleton className="h-14 w-56" />
      <Skeleton className="h-56" />
      <Skeleton className="h-96" />
    </div>
  );
}
