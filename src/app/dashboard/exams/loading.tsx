import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function ExamsLoading() {
  return (
    <div className="space-y-6" aria-label="Loading exams">
      <div className="space-y-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      {[1, 2, 3].map((item) => (
        <Card key={item} className="space-y-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-6 w-64 max-w-full" />
          <Skeleton className="h-4 w-80 max-w-full" />
          <Skeleton className="h-11 w-36" />
        </Card>
      ))}
    </div>
  );
}
