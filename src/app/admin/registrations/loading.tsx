import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function RegistrationsLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading registration approvals...</span>
      <header className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </header>
      {Array.from({ length: 3 }, (_, index) => (
        <Card key={index} className="space-y-4" aria-hidden="true">
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, field) => (
              <div key={field} className="space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-5 w-44 max-w-full" />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 border-t border-border pt-4">
            <Skeleton className="h-11 w-28" />
            <Skeleton className="h-11 w-28" />
          </div>
        </Card>
      ))}
    </div>
  );
}
