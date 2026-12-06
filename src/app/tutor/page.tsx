import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, CalendarDays, ClipboardCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { buttonClass } from "@/components/ui/button";
import { formatLagos } from "@/lib/dates";
import { one } from "@/lib/utils";
import { proposeSession } from "./actions";

export const metadata: Metadata = { title: "Tutor dashboard" };

type TutorSubject = {
  subject_id: string;
  subjects: { name: string } | { name: string }[] | null;
};

type TutorSession = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  status: string;
  decision_reason: string | null;
  subjects: { name: string } | { name: string }[] | null;
};

const sessionStatuses: Record<string, { label: string; className: string }> = {
  proposed: { label: "Awaiting approval", className: "border-transparent bg-warning-bg text-warning" },
  approved: { label: "Approved", className: "border-transparent bg-success-bg text-success" },
  rejected: { label: "Not approved", className: "border-transparent bg-danger-bg text-danger" },
  cancelled: { label: "Cancelled", className: "border-border bg-background text-muted" },
};

function SessionStatusBadge({ status }: { status: string }) {
  const presentation = sessionStatuses[status] ?? {
    label: "Unknown status",
    className: "border-border bg-background text-muted",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${presentation.className}`}>
      {presentation.label}
    </span>
  );
}

function OverviewCard({
  label,
  value,
  description,
  Icon,
}: {
  label: string;
  value: number;
  description: string;
  Icon: typeof BookOpen;
}) {
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-muted">{label}</p>
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/10 text-accent">
          <Icon size={20} aria-hidden="true" />
        </span>
      </div>
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-sm text-muted">{description}</p>
    </Card>
  );
}

export default async function TutorPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const now = new Date().toISOString();
  const [
    { data: profile, error: profileError },
    { data: assignmentRows, error: assignmentsError },
    { data: upcomingRows, count: upcomingCount, error: upcomingError },
    { count: proposedCount, error: proposedError },
    { data: recentRows, error: recentError },
  ] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("tutor_subjects").select("subject_id, subjects(name)").eq("tutor_id", user.id),
    supabase
      .from("tutorial_sessions")
      .select("id, title, starts_at, ends_at, status, subjects(name)", { count: "exact" })
      .eq("tutor_id", user.id)
      .eq("status", "approved")
      .gte("starts_at", now)
      .order("starts_at", { ascending: true })
      .limit(5),
    supabase
      .from("tutorial_sessions")
      .select("id", { count: "exact", head: true })
      .eq("tutor_id", user.id)
      .eq("status", "proposed"),
    supabase
      .from("tutorial_sessions")
      .select("id, title, starts_at, ends_at, status, decision_reason, subjects(name)")
      .eq("tutor_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  if (profileError || assignmentsError || upcomingError || proposedError || recentError) {
    console.error("Tutor dashboard data could not be loaded.", {
      profileError: profileError?.message,
      assignmentsError: assignmentsError?.message,
      upcomingError: upcomingError?.message,
      proposedError: proposedError?.message,
      recentError: recentError?.message,
    });
    throw new Error("Tutor dashboard data could not be loaded.");
  }

  const assignedSubjects = (assignmentRows ?? []) as unknown as TutorSubject[];
  const upcomingSessions = (upcomingRows ?? []) as unknown as TutorSession[];
  const recentSessions = (recentRows ?? []) as unknown as TutorSession[];
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || "Tutor";

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-accent">Teaching workspace</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Welcome back, {firstName}</h1>
          <p className="mt-2 text-sm text-muted">Your courses, session schedule, and teaching activity.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="#session-proposal" className={buttonClass("primary")}>Propose a session</Link>
          <Link href="/tutor/profile" className={buttonClass("secondary")}>Edit public profile</Link>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Teaching overview">
        <OverviewCard
          label="Assigned courses"
          value={assignedSubjects.length}
          description="Courses you can teach"
          Icon={BookOpen}
        />
        <OverviewCard
          label="Upcoming sessions"
          value={upcomingCount ?? 0}
          description="Approved sessions still to come"
          Icon={CalendarDays}
        />
        <OverviewCard
          label="Awaiting approval"
          value={proposedCount ?? 0}
          description="Session proposals with administrators"
          Icon={ClipboardCheck}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Upcoming sessions</h2>
            <p className="mt-1 text-sm text-muted">Your next approved teaching sessions.</p>
          </div>
          {upcomingSessions.length === 0 ? (
            <p className="rounded-control border border-dashed border-border p-4 text-sm text-muted">
              No upcoming sessions are scheduled. Propose a session when you are ready.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {upcomingSessions.map((session) => (
                <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 space-y-1">
                    <p className="break-words font-semibold">{session.title}</p>
                    <p className="text-sm text-muted">
                      {one(session.subjects)?.name ?? "Course"} · {formatLagos(session.starts_at)}
                    </p>
                  </div>
                  <Link href={`/tutor/sessions/${session.id}`} className={buttonClass("secondary", "md", "shrink-0")}>
                    Roster &amp; attendance
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card id="assigned-subjects" className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Your assigned courses</h2>
            <p className="mt-1 text-sm text-muted">You can propose sessions for these courses.</p>
          </div>
          {assignedSubjects.length === 0 ? (
            <p className="rounded-control border border-dashed border-border p-4 text-sm text-muted">
              No courses are assigned to your account yet. Ask an administrator to assign your teaching courses.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {assignedSubjects.map((subject) => (
                <li key={subject.subject_id} className="rounded-full border border-border bg-background px-3 py-2 text-sm font-semibold">
                  {one(subject.subjects)?.name ?? "Course"}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <section className="space-y-3" aria-labelledby="session-activity">
        <div>
          <h2 id="session-activity" className="text-lg font-semibold">Session activity</h2>
          <p className="mt-1 text-sm text-muted">Check proposal decisions and open attendance for approved sessions.</p>
        </div>
        {recentSessions.length === 0 ? (
          <Card><p className="text-sm text-muted">Your session proposals and decisions will appear here.</p></Card>
        ) : (
          <ul className="space-y-3">
            {recentSessions.map((session) => (
              <li key={session.id}>
                <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words font-semibold">{session.title}</p>
                      <SessionStatusBadge status={session.status} />
                    </div>
                    <p className="text-sm text-muted">
                      {one(session.subjects)?.name ?? "Course"} · {formatLagos(session.starts_at)}
                    </p>
                    {session.decision_reason ? (
                      <p className="break-words text-sm text-muted">Administrator note: {session.decision_reason}</p>
                    ) : null}
                  </div>
                  {session.status === "approved" ? (
                    <Link href={`/tutor/sessions/${session.id}`} className={buttonClass("secondary", "md", "shrink-0")}>
                      Roster &amp; attendance
                    </Link>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="session-proposal-heading">
        <Card id="session-proposal" className="space-y-4">
          <div>
            <h2 id="session-proposal-heading" className="text-lg font-semibold">Propose a session</h2>
            <p className="mt-1 text-sm text-muted">Administrators approve the schedule and assign a venue or meeting link. All times are West Africa Time.</p>
          </div>
          {assignedSubjects.length === 0 ? (
            <p className="text-sm text-muted">Session proposals are available after an administrator assigns you a course.</p>
          ) : (
            <ActionForm action={proposeSession} submitLabel="Send proposal" pendingLabel="Sending...">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="subject" className="block text-sm font-semibold">Course</label>
                  <select id="subject" name="subject" required className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                    {assignedSubjects.map((subject) => (
                      <option key={subject.subject_id} value={subject.subject_id}>{one(subject.subjects)?.name ?? "Course"}</option>
                    ))}
                  </select>
                </div>
                <Field label="Title" id="title" required />
                <Field label="Starts" id="starts" type="datetime-local" required />
                <Field label="Ends" id="ends" type="datetime-local" required />
                <div className="space-y-1.5">
                  <label htmlFor="mode" className="block text-sm font-semibold">Format</label>
                  <select id="mode" name="mode" className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                    <option value="physical">In person</option>
                    <option value="online">Online</option>
                  </select>
                </div>
                <Field label="Capacity" id="capacity" type="number" min={1} defaultValue={50} required />
                <Field label="Preferred venue (optional)" id="venue" />
                <Field label="Meeting link (optional)" id="url" type="url" />
              </div>
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                <input type="checkbox" name="compulsory" className="size-5" />
                Compulsory for every student registered for the course
              </label>
            </ActionForm>
          )}
        </Card>
      </section>
    </div>
  );
}
