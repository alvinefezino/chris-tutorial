import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminExamLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading exam editor...</span>
      <Skeleton className="h-5 w-32" />
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-8 w-64 max-w-full" />
          <Skeleton className="h-8 w-24 rounded-full" />
        </div>
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </header>
      <Card className="space-y-4">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-11 w-full" />
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
        <Skeleton className="h-11 w-36" />
      </Card>
      <section className="space-y-3">
        <Skeleton className="h-6 w-44" />
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index} className="space-y-3">
            <Skeleton className="h-5 w-full max-w-2xl" />
            <Skeleton className="h-4 w-4/5 max-w-xl" />
            <Skeleton className="h-11 w-36" />
          </Card>
        ))}
      </section>
    </div>
  );
}
