import { PublicHeader } from "@/components/layout/public-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="min-h-dvh" role="status" aria-live="polite">
      <span className="sr-only">Loading the website...</span>
      <PublicHeader />
      <main>
        <section className="bg-navy text-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-[3fr_2fr] md:py-20">
            <div className="space-y-5">
              <Skeleton className="h-9 w-full max-w-xl bg-white/20 md:h-12" />
              <Skeleton className="h-9 w-4/5 max-w-lg bg-white/20 md:h-12" />
              <Skeleton className="mt-4 h-4 w-full max-w-xl bg-white/15" />
              <Skeleton className="h-4 w-5/6 max-w-lg bg-white/15" />
              <div className="flex gap-3 pt-3">
                <Skeleton className="h-11 w-36 bg-white/20" />
                <Skeleton className="h-11 w-24 bg-white/15" />
              </div>
            </div>
            <div className="space-y-4 rounded-card border border-white/20 p-5">
              <Skeleton className="h-6 w-3/5 bg-white/20" />
              <Skeleton className="h-4 w-full bg-white/15" />
              <Skeleton className="h-4 w-5/6 bg-white/15" />
              <Skeleton className="h-4 w-4/5 bg-white/15" />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl space-y-4 px-4 py-12">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </section>

        <section className="mx-auto max-w-6xl px-4 py-8">
          <Skeleton className="h-7 w-40" />
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="space-y-3 rounded-card border border-border bg-surface p-4">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-border bg-surface">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="space-y-3">
                <Skeleton className="size-6" />
                <Skeleton className="h-5 w-3/5" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-6" aria-hidden="true">
          <Skeleton className="size-4" />
          <Skeleton className="h-4 w-56 max-w-full" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-40" />
        </div>
      </footer>
    </div>
  );
}
