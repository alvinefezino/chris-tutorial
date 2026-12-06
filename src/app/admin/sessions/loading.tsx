import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminSessionsLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading tutorial sessions...</span>
      <header className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </header>
      <div className="flex flex-wrap gap-3" aria-hidden="true">
        <Skeleton className="h-11 w-40" />
        <Skeleton className="h-11 w-36" />
      </div>
      <section className="space-y-4">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} className="space-y-3">
            <Skeleton className="h-5 w-52 max-w-full" />
            <Skeleton className="h-4 w-72 max-w-full" />
            <Skeleton className="h-4 w-48 max-w-full" />
            <div className="flex flex-wrap gap-3">
              <Skeleton className="h-11 w-40" />
              <Skeleton className="h-11 w-40" />
            </div>
          </Card>
        ))}
      </section>
    </div>
  );
}
