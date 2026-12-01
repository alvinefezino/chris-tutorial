import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui/field";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatLagos } from "@/lib/dates";
import { createExam } from "./actions";

export const metadata: Metadata = { title: "Exams" };

export default async function AdminExamsPage() {
  await requirePermission("exams.manage");
  const supabase = await createClient();
  const [{ data: exams, error: examsError }, { data: subjects, error: subjectsError }] = await Promise.all([
    supabase.from("exams").select("id, title, status, opens_at, closes_at, subjects(name)").order("created_at", { ascending: false }),
    supabase.from("subjects").select("id, name").order("name"),
  ]);
  if (examsError || subjectsError) throw new Error("Exam administration data could not be loaded.");

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Exams</h1>
        <p className="mt-1 text-muted">Create multiple-choice exams, set their schedule, and publish them to eligible students.</p>
      </header>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Create an exam</h2>
        {(subjects ?? []).length === 0 ? <p className="text-sm text-muted">Add a subject before creating an exam.</p> : (
          <ActionForm action={createExam} submitLabel="Create draft exam" pendingLabel="Creating exam...">
            <div className="space-y-1.5">
              <label htmlFor="subject_id" className="block text-sm font-semibold">Subject</label>
              <select id="subject_id" name="subject_id" required className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                <option value="">Choose a subject</option>
                {(subjects ?? []).map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
            </div>
            <Field label="Exam title" id="title" required maxLength={120} />
            <div className="space-y-1.5">
              <label htmlFor="description" className="block text-sm font-semibold">Instructions (optional)</label>
              <textarea id="description" name="description" rows={3} maxLength={1000} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
            </div>
            <Field label="Duration in minutes" id="duration_minutes" type="number" min={1} max={300} defaultValue={30} required />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Opens (WAT)" id="opens_at" type="datetime-local" required />
              <Field label="Closes (WAT)" id="closes_at" type="datetime-local" required />
            </div>
          </ActionForm>
        )}
      </Card>

      <section className="space-y-3" aria-labelledby="exams-list">
        <h2 id="exams-list" className="text-lg font-semibold">Exam list</h2>
        {(exams ?? []).length === 0 ? <Card><p className="text-muted">No exams have been created.</p></Card> : (
          <ul className="space-y-3">
            {(exams ?? []).map((exam) => {
              const subject = Array.isArray(exam.subjects) ? exam.subjects[0] : exam.subjects;
              return (
                <li key={exam.id}>
                  <Link href={`/admin/exams/${exam.id}`} className="block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                    <Card className="flex flex-wrap items-center justify-between gap-3 hover:border-accent">
                      <div>
                        <p className="font-semibold">{exam.title}</p>
                        <p className="text-sm text-muted">{subject?.name} · {formatLagos(exam.opens_at)} to {formatLagos(exam.closes_at)}</p>
                      </div>
                      <span className="rounded-control border border-border px-3 py-1 text-sm capitalize">{exam.status}</span>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
