import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Admin dashboard" };

type MetricValue = { value: number | null; failed: boolean; suffix?: string };
type CountQuery = PromiseLike<{ count: number | null; error: { message: string } | null }>;

async function loadCount(query: CountQuery, label: string): Promise<MetricValue> {
  const { count, error } = await query;
  if (error) {
    console.error(`Admin dashboard could not load ${label}:`, error.message);
    return { value: null, failed: true };
  }
  return { value: count ?? 0, failed: false };
}

function getRecentMonths(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const lagosOffset = 60 * 60 * 1000;

  return Array.from({ length: 6 }, (_, index) => {
    const monthStart = new Date(Date.UTC(year, month - 1 - (5 - index), 1) - lagosOffset);
    const nextMonthStart = new Date(Date.UTC(year, month - (5 - index), 1) - lagosOffset);
    return {
      label: new Intl.DateTimeFormat("en-NG", { month: "short", timeZone: "Africa/Lagos" }).format(monthStart),
      start: monthStart.toISOString(),
      end: nextMonthStart.toISOString(),
    };
  });
}

function MetricCard({
  title,
  detail,
  metric,
  icon: Icon,
  href,
}: {
  title: string;
  detail: string;
  metric: MetricValue;
  icon: LucideIcon;
  href?: string;
}) {
  const content = (
    <Card className={`h-full space-y-4 ${href ? "transition-colors hover:border-accent" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-muted">{title}</p>
          <p className={`mt-2 text-3xl font-bold tracking-tight ${metric.failed ? "text-danger" : ""}`}>
            {metric.failed ? "Unavailable" : `${metric.value?.toLocaleString("en-NG")}${metric.suffix ?? ""}`}
          </p>
        </div>
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-control bg-accent/10 text-accent">
          <Icon size={20} aria-hidden="true" />
        </span>
      </div>
      <p className={`text-sm ${metric.failed ? "text-danger" : "text-muted"}`}>
        {metric.failed ? "Could not load this statistic. Refresh to try again." : detail}
      </p>
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      {content}
    </Link>
  ) : content;
}

function RegistrationTrend({ months }: { months: { label: string; count: number }[] }) {
  const max = Math.max(1, ...months.map((month) => month.count));
  const points = months.map((month, index) => {
    const x = 28 + (index * 544) / Math.max(1, months.length - 1);
    const y = 154 - (month.count / max) * 128;
    return { x, y };
  });

  return (
    <Card className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Registration activity</h2>
        <p className="mt-1 text-sm text-muted">Subject registrations created over the last six months.</p>
      </div>
      <svg viewBox="0 0 600 180" role="img" aria-labelledby="registration-chart-title registration-chart-description" className="h-52 w-full overflow-visible">
        <title id="registration-chart-title">Monthly subject registrations</title>
        <desc id="registration-chart-description">
          {months.map(({ label, count }) => `${label}: ${count}`).join(", ")}
        </desc>
        {[26, 68, 111, 154].map((y) => (
          <line key={y} x1="20" x2="580" y1={y} y2={y} stroke="var(--border)" strokeDasharray="4 5" />
        ))}
        <polyline
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
        />
        {points.map(({ x, y }, index) => (
          <circle key={months[index].label} cx={x} cy={y} r="5" fill="var(--accent)" />
        ))}
      </svg>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6" aria-label="Registration counts by month">
        {months.map(({ label, count }) => (
          <div key={label} className="border-t border-border pt-2">
            <p className="text-xs font-medium text-muted">{label}</p>
            <p className="mt-1 font-semibold">{count.toLocaleString("en-NG")}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}

const paymentStatuses = [
  { key: "pending", label: "Pending", className: "bg-warning" },
  { key: "succeeded", label: "Succeeded", className: "bg-success" },
  { key: "failed", label: "Failed", className: "bg-danger" },
  { key: "abandoned", label: "Abandoned", className: "bg-muted" },
] as const;

function PaymentStatusChart({ values }: { values: MetricValue[] }) {
  if (values.some((value) => value.failed)) {
    return (
      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Payments by status</h2>
          <p className="mt-1 text-sm text-muted">All-time payment records grouped by their current status.</p>
        </div>
        <p className="text-sm text-danger" role="alert">Payment status data could not be loaded. Refresh to try again.</p>
      </Card>
    );
  }

  const total = values.reduce((sum, item) => sum + (item.value ?? 0), 0);
  return (
    <Card className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Payments by status</h2>
        <p className="mt-1 text-sm text-muted">All-time payment records grouped by their current status.</p>
      </div>
      <div className="space-y-4">
        {paymentStatuses.map((status, index) => {
          const value = values[index].value ?? 0;
          const percentage = total > 0 ? (value / total) * 100 : 0;
          return (
            <div key={status.key} aria-label={`${status.label}: ${value.toLocaleString("en-NG")} payments`}>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">{status.label}</span>
                <span className="text-muted">{value.toLocaleString("en-NG")}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-background">
                <div className={`h-full rounded-full ${status.className}`} style={{ width: `${percentage}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export default async function AdminDashboard() {
  const [
    canRecords,
    canVerify,
    canApprove,
    canTutors,
    canBilling,
    canRefunds,
    canSubjects,
    canAdminActions,
  ] = await Promise.all([
    hasPermission("records.view"),
    hasPermission("verification.review"),
    hasPermission("registrations.approve"),
    hasPermission("tutors.manage"),
    hasPermission("billing.manage"),
    hasPermission("refunds.process"),
    hasPermission("subjects.manage"),
    hasPermission("admin.actions"),
  ]);
  const canFinance = canBilling || canRefunds;
  const supabase = await createClient();
  const now = new Date();
  const nowIso = now.toISOString();

  const [students, verification, approvals, tutors, sessions, paymentCounts, registrationCounts] = await Promise.all([
    canRecords
      ? loadCount(supabase.from("students").select("user_id", { count: "exact", head: true }), "student records")
      : Promise.resolve(null),
    canVerify
      ? supabase.rpc("list_verification_queue").then(({ data, error }) => {
          if (error) {
            console.error("Admin dashboard could not load verification queue:", error.message);
            return { value: null, failed: true, suffix: "" };
          }
          const length = (data ?? []).length;
          return { value: length, failed: false, suffix: length === 100 ? "+" : "" };
        })
      : Promise.resolve(null),
    canApprove
      ? loadCount(
          supabase.from("subject_registrations").select("id", { count: "exact", head: true }).eq("status", "pending"),
          "pending registrations",
        )
      : Promise.resolve(null),
    canTutors
      ? supabase.rpc("list_tutors").then(({ data, error }) => {
          if (error) {
            console.error("Admin dashboard could not load tutors:", error.message);
            return { value: null, failed: true };
          }
          const rows = (data ?? []) as { is_active: boolean }[];
          return { value: rows.filter((tutor) => tutor.is_active).length, failed: false };
        })
      : Promise.resolve(null),
    canTutors
      ? loadCount(
          supabase
            .from("tutorial_sessions")
            .select("id", { count: "exact", head: true })
            .eq("status", "approved")
            .gte("starts_at", nowIso),
          "upcoming sessions",
        )
      : Promise.resolve(null),
    canFinance
      ? Promise.all(paymentStatuses.map(({ key }) =>
          loadCount(
            supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", key),
            `${key} payments`,
          ),
        ))
      : Promise.resolve(null),
    canRecords || canApprove
      ? Promise.all(getRecentMonths(now).map(({ start, end }) =>
          loadCount(
            supabase
              .from("subject_registrations")
              .select("id", { count: "exact", head: true })
              .gte("created_at", start)
              .lt("created_at", end),
            "registration activity",
          ),
        ))
      : Promise.resolve(null),
  ]);

  const metrics = [
    students ? { title: "Student records", detail: "All student accounts in the portal.", metric: students, icon: Users, href: "/admin/students" } : null,
    verification ? {
      title: "Verification queue",
      detail: `${verification.value === 100 ? "100+" : verification.value ?? 0} applications awaiting review.`,
      metric: verification,
      icon: ShieldCheck,
      href: "/admin/verification",
    } : null,
    approvals ? { title: "Registration approvals", detail: "Subject requests waiting for a decision.", metric: approvals, icon: ClipboardCheck, href: "/admin/registrations" } : null,
    paymentCounts ? { title: "Pending payments", detail: "Payments awaiting confirmation.", metric: paymentCounts[0], icon: CreditCard, href: canBilling ? "/admin/payments" : undefined } : null,
    tutors ? { title: "Active tutors", detail: "Tutors with active accounts.", metric: tutors, icon: GraduationCap, href: "/admin/tutors" } : null,
    sessions ? { title: "Upcoming sessions", detail: "Approved sessions scheduled from now onward.", metric: sessions, icon: CalendarDays, href: "/admin/sessions" } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);
  const quickLinks = [
    canVerify ? { href: "/admin/verification", label: "Review verification", variant: "primary" as const } : null,
    canApprove ? { href: "/admin/registrations", label: "Approve registrations", variant: "secondary" as const } : null,
    canBilling ? { href: "/admin/payments", label: "View payments", variant: "secondary" as const } : null,
    canTutors ? { href: "/admin/tutors", label: "Manage tutors", variant: "secondary" as const } : null,
    canSubjects ? { href: "/admin/subjects", label: "Manage subjects", variant: "secondary" as const } : null,
    canAdminActions ? { href: "/admin/website", label: "Edit website content", variant: "secondary" as const } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-accent">Staff workspace</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Admin dashboard</h1>
          <p className="mt-2 max-w-2xl text-muted">A live overview of the records and operations you have permission to manage.</p>
        </div>
      </header>

      {metrics.length > 0 ? (
        <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {metrics.map((item) => <MetricCard key={item.title} {...item} />)}
        </section>
      ) : (
        <Card>
          <p className="font-semibold">No dashboard metrics are available for this account.</p>
          <p className="mt-1 text-sm text-muted">Your administrator can grant the permissions needed to view staff activity.</p>
        </Card>
      )}

      <section aria-label="Activity charts" className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        {registrationCounts ? (
          registrationCounts.some((item) => item.failed) ? (
            <Card className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold">Registration activity</h2>
                <p className="mt-1 text-sm text-muted">Subject registrations created over the last six months.</p>
              </div>
              <p className="text-sm text-danger" role="alert">Registration activity could not be loaded. Refresh to try again.</p>
            </Card>
          ) : (
            <RegistrationTrend months={getRecentMonths(now).map(({ label }, index) => ({
              label,
              count: registrationCounts[index].value ?? 0,
            }))} />
          )
        ) : null}
        {paymentCounts ? <PaymentStatusChart values={paymentCounts} /> : null}
      </section>

      {quickLinks.length > 0 ? (
        <section className="space-y-3" aria-labelledby="quick-actions-heading">
          <div>
            <h2 id="quick-actions-heading" className="text-lg font-semibold">Quick actions</h2>
            <p className="mt-1 text-sm text-muted">Jump to the tasks that need your attention.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {quickLinks.map((item) => (
              <Link key={item.href} href={item.href} className={buttonClass(item.variant)}>{item.label}</Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
