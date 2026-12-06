import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { ActionForm } from "@/components/action-form";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatLagos } from "@/lib/dates";
import { publishExamResults } from "../exams/actions";

export const metadata: Metadata = { title: "Exam results" };

export default async function AdminResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ exam?: string }>;
}) {
  await requirePermission("results.publish");
  const { exam: selectedId } = await searchParams;
  const parsedId = z.uuid().safeParse(selectedId);
  const supabase = await createClient();
  const { data: exams, error: examsError } = await supabase
    .from("exams")
    .select("id, title, closes_at, results_published_at")
    .eq("status", "published")
    .order("closes_at", { ascending: false });
  if (examsError) throw new Error("Exam results could not be loaded.");
  const selected = parsedId.success ? (exams ?? []).find((item) => item.id === parsedId.data) : null;
  let results: {
    attempt_id: string;
    student_name: string | null;
    student_email: string;
    score_points: number;
    max_points: number;
    submitted_at: string;
    violation_type: string | null;
  }[] = [];
  if (selected) {
    const response = await supabase.rpc("list_exam_results", { p_exam: selected.id });
    if (response.error) throw new Error("Student exam scores could not be loaded.");
    results = response.data ?? [];
  }
  const canPublish = Boolean(selected && !selected.results_published_at);
  const examsList = exams ?? [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Exam results</h1>
        <p className="mt-1 text-muted">Review submitted scores. Students can see them only after you publish results.</p>
      </header>

      {examsList.length === 0 ? <Card><p className="text-muted">No published exams yet.</p></Card> : (
        <section className="space-y-3" aria-labelledby="select-exam">
          <h2 id="select-exam" className="text-lg font-semibold">Choose an exam</h2>
          <ul className="space-y-2">
            {examsList.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/admin/results?exam=${item.id}`}
                  aria-current={selected?.id === item.id ? "page" : undefined}
                  className="block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Card className={`flex flex-wrap items-center justify-between gap-2 ${selected?.id === item.id ? "border-accent" : ""}`}>
                    <span className="font-semibold">{item.title}</span>
                    <span className="text-sm text-muted">
                      {item.results_published_at ? "Results published" : `Closes ${formatLagos(item.closes_at)}`}
                    </span>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selected ? (
        <section className="space-y-3" aria-labelledby="scores">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="scores" className="text-lg font-semibold">Scores: {selected.title}</h2>
            {canPublish ? (
              <div className="space-y-2">
                <p className="text-sm text-muted">The exam must be closed before publication.</p>
                <ActionForm
                  action={publishExamResults}
                  submitLabel="Publish results"
                  pendingLabel="Publishing..."
                  confirmation={{
                    title: "Publish these results?",
                    description: "Make the selected exam results visible to students? Published results will become available in the GPA calculator.",
                    confirmLabel: "Publish results",
                  }}
                >
                  <input type="hidden" name="exam_id" value={selected.id} />
                </ActionForm>
              </div>
            ) : selected.results_published_at ? (
              <p className="text-sm font-semibold text-success">Published {formatLagos(selected.results_published_at)}</p>
            ) : (
              <p className="text-sm text-muted">Results can be published after the exam closes.</p>
            )}
          </div>
          {(results ?? []).length === 0 ? <Card><p className="text-muted">No students have submitted this exam yet.</p></Card> : (
            <ul className="space-y-2">
              {(results ?? []).map((result) => (
                <li key={result.attempt_id}>
                  <Card className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{result.student_name ?? result.student_email}</p>
                      <p className="text-sm text-muted">{result.student_email}</p>
                      {result.violation_type ? (
                        <p className="text-sm font-semibold text-danger">Terminal violation: {result.violation_type.replaceAll("_", " ")}</p>
                      ) : null}
                    </div>
                    <p className="font-semibold">{result.score_points} / {result.max_points}</p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : parsedId.success ? <Card><p className="text-muted">That exam is unavailable.</p></Card> : null}
    </div>
  );
}
