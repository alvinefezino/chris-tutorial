import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function PaymentsLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading payments...</span>
      <Skeleton className="h-8 w-40" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Card className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-7 w-32" />
        </Card>
        <Card className="space-y-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-4 w-full max-w-xs" />
        </Card>
      </div>
      <section className="space-y-3">
        <Skeleton className="h-6 w-56" />
        {Array.from({ length: 2 }, (_, index) => (
          <Card key={index} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, field) => (
                <div key={field} className="space-y-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-5 w-40 max-w-full" />
                </div>
              ))}
            </div>
            <Skeleton className="h-11 w-40" />
            <div className="flex flex-wrap gap-3">
              <Skeleton className="h-11 w-40" />
              <Skeleton className="h-11 w-40" />
            </div>
          </Card>
        ))}
      </section>
      <div className="flex flex-wrap gap-3" aria-hidden="true">
        <Skeleton className="h-11 w-36" />
        <Skeleton className="h-11 w-28" />
      </div>
      <Card className="space-y-4">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="grid grid-cols-2 gap-3 border-b border-border pb-3 last:border-0 sm:grid-cols-5">
            {Array.from({ length: 5 }, (_, cell) => (
              <Skeleton key={cell} className={`h-5 ${cell === 0 ? "w-40" : "w-24"} max-w-full`} />
            ))}
          </div>
        ))}
      </Card>
    </div>
  );
}
