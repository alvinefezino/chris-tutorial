import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function TransferLoading() {
  return (
    <div className="max-w-xl space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading bank transfer...</span>
      <Skeleton className="h-5 w-44" />
      <header className="space-y-2">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-52" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </header>
      <Card className="space-y-3">
        <Skeleton className="h-6 w-48" />
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-36 max-w-full" />
            </div>
          ))}
        </div>
      </Card>
      <Card className="space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-11 w-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-11 w-52" />
      </Card>
    </div>
  );
}
