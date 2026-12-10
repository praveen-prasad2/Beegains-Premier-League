import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="container-page py-10 sm:py-14" aria-busy="true" aria-label="Loading auction">
      <Skeleton className="h-12 w-72" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Skeleton className="h-[28rem]" />
        <div className="space-y-6">
          <Skeleton className="h-64" />
          <Skeleton className="h-48" />
        </div>
      </div>
    </div>
  );
}
