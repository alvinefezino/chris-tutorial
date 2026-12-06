import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function RefundsLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading refund requests...</span>
      <Skeleton className="h-8 w-40" />
      <section className="space-y-4">
        <Skeleton className="h-6 w-56" />
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, field) => (
                <div key={field} className="space-y-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-5 w-44 max-w-full" />
                </div>
              ))}
            </div>
            <Skeleton className="h-4 w-full max-w-xl" />
            <div className="space-y-3">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-40" />
            </div>
          </Card>
        ))}
      </section>
      <section className="space-y-3">
        <Skeleton className="h-6 w-32" />
        <Card className="space-y-3">
          {Array.from({ length: 2 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </Card>
      </section>
    </div>
  );
}
