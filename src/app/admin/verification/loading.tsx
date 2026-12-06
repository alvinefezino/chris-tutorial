import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function VerificationLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading verification queue...</span>
      <header className="space-y-2">
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </header>
      {Array.from({ length: 3 }, (_, index) => (
        <Card key={index} className="space-y-4" aria-hidden="true">
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, field) => (
              <div key={field} className="space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-5 w-48 max-w-full" />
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
