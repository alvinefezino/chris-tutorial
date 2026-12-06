import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function VerifyStudentLoading() {
  return (
    <div className="max-w-xl space-y-4" role="status" aria-live="polite">
      <span className="sr-only">Checking student ID...</span>
      <Skeleton className="h-8 w-56 max-w-full" />
      <Card className="space-y-3">
        <Skeleton className="h-8 w-32 rounded-full" />
        <Skeleton className="h-7 w-56 max-w-full" />
        <Skeleton className="h-5 w-48 max-w-full" />
        <Skeleton className="h-4 w-36" />
      </Card>
    </div>
  );
}
