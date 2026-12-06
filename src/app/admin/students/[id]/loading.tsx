import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function StudentLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading student record...</span>
      <Skeleton className="h-5 w-36" />
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-8 w-28 rounded-full" />
      </div>
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-40 max-w-full" />
            </div>
          ))}
        </div>
      </Card>
      <Card className="space-y-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full max-w-2xl" />
        <Skeleton className="h-11 w-44" />
      </Card>
      <Card className="space-y-3">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-11 w-36" />
      </Card>
      <section className="space-y-3">
        <Skeleton className="h-6 w-56" />
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} className="space-y-2">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-4 w-32" />
          </Card>
        ))}
      </section>
    </div>
  );
}
