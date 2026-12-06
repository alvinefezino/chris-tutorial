import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function StudentsLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading student records...</span>
      <Skeleton className="h-8 w-40" />
      <div className="flex flex-wrap items-end gap-3" aria-hidden="true">
        <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-11 w-72 max-w-full" /></div>
        <div className="space-y-2"><Skeleton className="h-4 w-16" /><Skeleton className="h-11 w-40" /></div>
        <Skeleton className="h-11 w-24" />
      </div>
      <Skeleton className="h-4 w-32" />
      <Card className="space-y-4 overflow-hidden" aria-hidden="true">
        <div className="grid grid-cols-2 gap-3 border-b border-border pb-3 sm:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-4 w-24 max-w-full" />)}
        </div>
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="grid grid-cols-2 gap-3 border-b border-border pb-4 last:border-0 sm:grid-cols-5">
            {Array.from({ length: 5 }, (_, cell) => (
              <div key={cell} className="space-y-2">
                <Skeleton className={`h-4 ${cell === 0 ? "w-40" : "w-24"} max-w-full`} />
                {cell === 0 || cell === 4 ? <Skeleton className="h-3 w-32 max-w-full" /> : null}
              </div>
            ))}
          </div>
        ))}
      </Card>
    </div>
  );
}
