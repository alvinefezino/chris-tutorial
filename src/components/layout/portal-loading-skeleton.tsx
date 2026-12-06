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
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="h-11 w-36" />
      </header>
      <div className="flex flex-wrap gap-3" aria-hidden="true">
        <Skeleton className="h-11 w-full max-w-xs" />
        <Skeleton className="h-11 w-36" />
        <Skeleton className="h-11 w-28" />
      </div>
      <Card className="space-y-4">
        <div className="grid grid-cols-2 gap-3 border-b border-border pb-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-4 w-24 max-w-full" />
          ))}
        </div>
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="grid grid-cols-2 gap-3 border-b border-border pb-3 last:border-0 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, cell) => (
              <Skeleton key={cell} className={`h-5 ${cell === 0 ? "w-40" : "w-24"} max-w-full`} />
            ))}
          </div>
        ))}
      </Card>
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
