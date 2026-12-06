import { PublicHeader } from "@/components/layout/public-header";
import { Skeleton } from "@/components/ui/skeleton";

export function PublicDirectorySkeleton({ team = false }: { team?: boolean }) {
  return (
    <div className="min-h-dvh" role="status" aria-live="polite">
      <span className="sr-only">Loading {team ? "team members" : "tutors"}...</span>
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 md:py-14">
        <Skeleton className="h-9 w-64 max-w-full md:h-11 md:w-80" />
        <Skeleton className="mt-4 h-4 w-full max-w-2xl" />
        <Skeleton className="mt-2 h-4 w-4/5 max-w-xl" />

        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card">
              {team ? (
                <Skeleton className="aspect-[4/3] w-full" />
              ) : (
                <div className="flex items-center gap-4">
                  <Skeleton className="size-14 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                </div>
              )}
              {team ? (
                <div className="space-y-2">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ) : null}
              {!team ? (
                <div className="flex flex-wrap gap-2" aria-hidden="true">
                  <Skeleton className="h-7 w-24 rounded-full" />
                  <Skeleton className="h-7 w-20 rounded-full" />
                  <Skeleton className="h-7 w-28 rounded-full" />
                </div>
              ) : null}
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </li>
          ))}
        </ul>
        <div className="mt-12 flex flex-wrap gap-3" aria-hidden="true">
          <Skeleton className="h-11 w-44" />
          <Skeleton className="h-11 w-48" />
        </div>
      </main>
    </div>
  );
}
