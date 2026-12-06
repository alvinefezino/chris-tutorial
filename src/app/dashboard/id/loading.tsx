import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function IdLoading() {
  return (
    <div className="max-w-xl space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading digital ID...</span>
      <Skeleton className="h-8 w-32" />
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-4">
            <Skeleton className="size-20 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-6 w-48 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-8 w-28 rounded-full" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-5 w-40 max-w-full" />
            </div>
          ))}
        </div>
        <Skeleton className="h-4 w-40" />
      </Card>
      <Card className="space-y-3">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-full max-w-lg" />
        <Skeleton className="size-60 max-w-full" />
        <Skeleton className="h-11 w-48" />
      </Card>
    </div>
  );
}
