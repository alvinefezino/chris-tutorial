import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type Variant = "admin" | "tutor" | "auth";

const loadingLabels: Record<Variant, string> = {
  admin: "administration page",
  tutor: "tutor page",
  auth: "account form",
};

function AdminSkeleton() {
  return (
    <>
      <header className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-56 max-w-full" />
        <Skeleton className="h-4 w-full max-w-2xl" />
      </header>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <Card key={index} className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-3">
                <Skeleton className="h-4 w-32 max-w-full" />
                <Skeleton className="h-8 w-20" />
              </div>
              <Skeleton className="size-11 rounded-control" />
            </div>
            <Skeleton className="h-4 w-44 max-w-full" />
          </Card>
        ))}
      </section>
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]" aria-hidden="true">
        <Card className="space-y-5">
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="flex h-52 items-end gap-3 border-b border-border px-3 pb-2">
            {["h-[42%]", "h-[68%]", "h-[51%]", "h-[84%]", "h-[61%]", "h-[93%]"].map((height, index) => (
              <Skeleton key={index} className={`w-full rounded-t-control ${height}`} />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="space-y-2 border-t border-border pt-2">
                <Skeleton className="h-3 w-10" />
                <Skeleton className="h-4 w-8" />
              </div>
            ))}
          </div>
        </Card>
        <Card className="space-y-5">
          <div className="space-y-2">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="space-y-2">
              <div className="flex justify-between gap-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-8" />
              </div>
              <Skeleton className="h-2.5 w-full rounded-full" />
            </div>
          ))}
        </Card>
      </section>
      <section className="space-y-3" aria-hidden="true">
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-56 max-w-full" />
        </div>
        <div className="flex flex-wrap gap-3">
          <Skeleton className="h-11 w-44" />
          <Skeleton className="h-11 w-48" />
          <Skeleton className="h-11 w-36" />
        </div>
      </section>
    </>
  );
}

function TutorSkeleton() {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-11 w-48 max-w-full" />
      </header>
      <Card className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-full max-w-2xl" />
        <div className="grid gap-3 sm:grid-cols-2" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-11 w-full" />
            </div>
          ))}
        </div>
        <Skeleton className="h-11 w-40" />
      </Card>
      <section className="space-y-3">
        <Skeleton className="h-6 w-36" />
        {Array.from({ length: 2 }, (_, index) => (
          <Card key={index} className="space-y-3">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-4 w-72 max-w-full" />
            <Skeleton className="h-4 w-40 max-w-full" />
          </Card>
        ))}
      </section>
    </>
  );
}

function AuthSkeleton() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-full max-w-sm" />
      </header>
      <div className="space-y-4" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
        <Skeleton className="h-11 w-full" />
      </div>
    </div>
  );
}

export function PortalLoadingSkeleton({ variant }: { variant: Variant }) {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading {loadingLabels[variant]}...</span>
      {variant === "admin" ? <AdminSkeleton /> : null}
      {variant === "tutor" ? <TutorSkeleton /> : null}
      {variant === "auth" ? <AuthSkeleton /> : null}
    </div>
  );
}
