import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function WebsiteContentLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading website content settings...</span>
      <header className="space-y-2">
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </header>
      <Card className="space-y-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className={index === 1 || index === 3 || index === 5 || index === 7 ? "h-24 w-full" : "h-11 w-full"} />
          </div>
        ))}
        <Skeleton className="h-11 w-48" />
      </Card>
      <Card className="space-y-3">
        <Skeleton className="h-6 w-56 max-w-full" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-11 w-full max-w-xl" />
        <Skeleton className="h-11 w-48" />
      </Card>
    </div>
  );
}
