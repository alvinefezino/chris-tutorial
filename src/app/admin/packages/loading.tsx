import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function PackagesLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading packages...</span>
      <header className="space-y-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-full max-w-2xl" />
        <Skeleton className="h-4 w-3/4 max-w-xl" />
      </header>
      <Card className="space-y-4" aria-hidden="true">
        <Skeleton className="h-6 w-36" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-11 w-full" />
            </div>
          ))}
        </div>
        <Skeleton className="h-11 w-40" />
      </Card>
      {Array.from({ length: 3 }, (_, index) => (
        <Card key={index} className="flex flex-wrap items-center justify-between gap-3" aria-hidden="true">
          <Skeleton className="h-5 w-48 max-w-full" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </Card>
      ))}
    </div>
  );
}
