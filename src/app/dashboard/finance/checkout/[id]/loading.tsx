import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function CheckoutLoading() {
  return (
    <div className="max-w-xl space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading checkout...</span>
      <Skeleton className="h-5 w-44" />
      <Skeleton className="h-8 w-40" />
      <Card className="space-y-2">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </Card>
      <Card className="space-y-4">
        <Skeleton className="h-6 w-48" />
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-40 max-w-full" />
            <Skeleton className="h-5 w-5" />
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-6 w-32" />
        </div>
        <Skeleton className="h-11 w-full" />
      </Card>
    </div>
  );
}
