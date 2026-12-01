import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { FeedbackAlert } from "@/components/ui/alert";
import { FeedbackToast } from "@/components/ui/toast";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatLagos } from "@/lib/dates";

export const metadata: Metadata = { title: "Exam Terminal" };

type StudentExam = {
  exam_id: string;
  subject_id: string;
  subject_name: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  opens_at: string;
  closes_at: string;
  attempt_status: string | null;
  results_published: boolean;
  can_start: boolean;
};

export default async function StudentExamsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; submitted?: string }>;
}) {
  await requireUser();
  const supabase = await createClient();
  const [{ data: exams, error }, params] = await Promise.all([
    supabase.rpc("list_student_exams"),
    searchParams,
  ]);
  if (error) throw new Error("Your exams could not be loaded.");
  const errorMessages: Record<string, string> = {
    verified: "Your student account must be verified before you can take exams.",
    registered: "You need an approved registration for this subject.",
    subscription: "An active subscription for this subject is required.",
    window: "This exam is not currently open.",
    unavailable: "This exam is no longer available.",
  };
  const examsList = (exams ?? []) as StudentExam[];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Exam Terminal</h1>
        <p className="mt-1 text-muted">Each exam allows one attempt. Your answers save automatically; results appear after staff publish them.</p>
      </header>
      {params.error && errorMessages[params.error] ? (
        <>
          <FeedbackToast tone="error" title="Exam access issue" description={errorMessages[params.error]} />
          <FeedbackAlert tone="warning" heading="Exam access issue">{errorMessages[params.error]}</FeedbackAlert>
        </>
      ) : null}
      {params.submitted ? (
        <>
          <FeedbackToast tone="success" title="Exam submitted" description="Check Results after they are published." />
          <FeedbackAlert tone="success" heading="Exam submitted">Check Results after they are published.</FeedbackAlert>
        </>
      ) : null}

      {examsList.length === 0 ? (
        <Card><p className="text-muted">There are no current or upcoming exams.</p></Card>
      ) : (
        <ul className="space-y-3">
          {examsList.map((exam) => {
            const canContinue = exam.attempt_status === "in_progress";
            const hasResult = exam.attempt_status === "submitted" && exam.results_published;
            const canStart = exam.can_start;
            return (
              <li key={exam.exam_id}>
                <Card className="space-y-3">
                  <div>
                    <p className="text-sm text-muted">{exam.subject_name}</p>
                    <h2 className="text-lg font-semibold">{exam.title}</h2>
                    {exam.description ? <p className="mt-1 text-sm">{exam.description}</p> : null}
                    <p className="mt-2 text-sm text-muted">{exam.duration_minutes} minutes · {formatLagos(exam.opens_at)} to {formatLagos(exam.closes_at)}</p>
                  </div>
                  {canContinue ? (
                    <Link href={`/dashboard/exams/${exam.exam_id}`} className="inline-flex min-h-11 items-center rounded-control bg-accent px-4 font-semibold text-accent-foreground hover:bg-accent-hover">Continue exam</Link>
                  ) : hasResult ? (
                    <p className="text-sm font-semibold text-success">Results published — see <Link href="/dashboard/results" className="underline underline-offset-4">Results</Link>.</p>
                  ) : exam.attempt_status === "submitted" ? (
                    <p className="text-sm text-muted">Submitted. Results will appear here after publication.</p>
                  ) : canStart ? (
                    <Link href={`/dashboard/exams/${exam.exam_id}`} className="inline-flex min-h-11 items-center rounded-control bg-accent px-4 font-semibold text-accent-foreground hover:bg-accent-hover">Start exam</Link>
                  ) : (
                    <p className="text-sm text-muted">You need a verified account, an approved subject registration, and an active subject subscription. The exam can only be started during its scheduled window.</p>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm"><Link href="/dashboard/results" className="font-semibold text-accent underline underline-offset-4">View published results</Link></p>
    </div>
  );
}
