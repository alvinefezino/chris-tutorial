import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function TutorSessionLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading session roster...</span>
      <Skeleton className="h-5 w-36" />
      <header className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </header>
      <Card className="space-y-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full max-w-2xl" />
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-11 w-44" />
      </Card>
      <section className="space-y-3">
        <Skeleton className="h-6 w-48" />
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} className="space-y-3">
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-4 w-36" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
            <Skeleton className="h-11 w-28" />
          </Card>
        ))}
      </section>
    </div>
  );
}
