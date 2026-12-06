import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui/field";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatLagos } from "@/lib/dates";
import { addExamQuestion, deleteExamQuestion, publishExam } from "../actions";

export const metadata: Metadata = { title: "Edit exam" };

export default async function AdminExamPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("exams.manage");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const [{ data: exam }, { data: questions, error }] = await Promise.all([
    supabase.from("exams").select("id, title, description, duration_minutes, opens_at, closes_at, status, subjects(name)").eq("id", id).maybeSingle(),
    supabase.from("exam_questions").select("id, prompt, options, correct_option, points").eq("exam_id", id).order("created_at"),
  ]);
  if (!exam || error) notFound();
  const subject = Array.isArray(exam.subjects) ? exam.subjects[0] : exam.subjects;
  const isDraft = exam.status === "draft";

  return (
    <div className="space-y-6">
      <Link href="/admin/exams" className="text-sm font-semibold text-accent underline underline-offset-4">Back to exams</Link>
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{exam.title}</h1>
          <span className="rounded-control border border-border px-3 py-1 text-sm capitalize">{exam.status}</span>
        </div>
        <p className="text-muted">{subject?.name} · {exam.duration_minutes} minutes</p>
        <p className="text-sm text-muted">{formatLagos(exam.opens_at)} to {formatLagos(exam.closes_at)}</p>
        {exam.description ? <p>{exam.description}</p> : null}
      </header>

      {isDraft ? (
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Add multiple-choice question</h2>
          <ActionForm action={addExamQuestion} submitLabel="Add question">
            <input type="hidden" name="exam_id" value={id} />
            <div className="space-y-1.5">
              <label htmlFor="prompt" className="block text-sm font-semibold">Question</label>
              <textarea id="prompt" name="prompt" rows={3} maxLength={2000} required className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Option 1" id="option_1" required maxLength={500} />
              <Field label="Option 2" id="option_2" required maxLength={500} />
              <Field label="Option 3" id="option_3" required maxLength={500} />
              <Field label="Option 4" id="option_4" required maxLength={500} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="correct_option" className="block text-sm font-semibold">Correct option</label>
                <select id="correct_option" name="correct_option" className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>Option {n}</option>)}
                </select>
              </div>
              <Field label="Points" id="points" type="number" min={1} max={100} defaultValue={1} required />
            </div>
          </ActionForm>
        </Card>
      ) : null}

      <section className="space-y-3" aria-labelledby="questions-heading">
        <h2 id="questions-heading" className="text-lg font-semibold">Questions ({questions?.length ?? 0})</h2>
        {(questions ?? []).length === 0 ? <Card><p className="text-muted">No questions yet. Add at least one before publishing.</p></Card> : (
          <ol className="space-y-3">
            {(questions ?? []).map((question, index) => (
              <li key={question.id}>
                <Card className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold">{index + 1}. {question.prompt}</h3>
                    <span className="shrink-0 text-sm text-muted">{question.points} pt{question.points === 1 ? "" : "s"}</span>
                  </div>
                  <ol className="list-inside list-[upper-alpha] space-y-1 text-sm">
                    {question.options.map((option: string, optionIndex: number) => (
                      <li key={`${question.id}-${optionIndex}`} className={optionIndex + 1 === question.correct_option ? "font-semibold text-success" : "text-muted"}>
                        {option}{optionIndex + 1 === question.correct_option ? " (correct)" : ""}
                      </li>
                    ))}
                  </ol>
                  {isDraft ? (
                    <ActionForm action={deleteExamQuestion} submitLabel="Delete question" variant="danger">
                      <input type="hidden" name="exam_id" value={id} />
                      <input type="hidden" name="question_id" value={question.id} />
                    </ActionForm>
                  ) : null}
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>

      {isDraft ? (
        <Card>
          <p className="mb-3 text-sm text-muted">Publishing makes this exam visible to eligible students during its scheduled window. Questions cannot be changed after publishing.</p>
          <ActionForm
            action={publishExam}
            submitLabel="Publish exam"
            pendingLabel="Publishing exam..."
            confirmation={{
              title: "Publish this exam?",
              description: "Make the exam visible to eligible students? Questions cannot be changed after publishing.",
              confirmLabel: "Publish exam",
            }}
          >
            <input type="hidden" name="exam_id" value={id} />
          </ActionForm>
        </Card>
      ) : null}
    </div>
  );
}
