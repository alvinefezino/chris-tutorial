import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function TutorProfileLoading() {
  return (
    <div className="max-w-xl space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading tutor profile...</span>
      <Skeleton className="h-5 w-36" />
      <header className="space-y-2">
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <Skeleton className="h-4 w-4/5 max-w-lg" />
      </header>
      <Card className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-11 w-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-11 w-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-36 w-full" />
        </div>
        <Skeleton className="h-11 w-36" />
      </Card>
    </div>
  );
}
