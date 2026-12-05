import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { getRoles, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Results" };

type StudentResult = {
  exam_id: string;
  exam_title: string;
  subject_name: string;
  score_points: number;
  max_points: number;
  submitted_at: string;
};

export default async function StudentResultsPage() {
  await requireUser();
  const roles = await getRoles();
  if (!roles.includes("student")) return <Card><p className="text-muted">Results are available to student accounts.</p></Card>;
  const supabase = await createClient();
  const { data: results, error } = await supabase.rpc("my_published_results");
  if (error) throw new Error("Your results could not be loaded.");
  const resultRows = (results ?? []) as StudentResult[];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Results</h1>
        <p className="mt-1 text-muted">Only results published by the exam team are shown.</p>
        <Link href="/dashboard/gpa" className="mt-3 inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground hover:bg-accent-hover">
          Estimate GPA / CGPA
        </Link>
      </header>
      {resultRows.length === 0 ? (
        <Card><p className="text-muted">You do not have any published results yet.</p></Card>
      ) : (
        <ul className="space-y-3">
          {resultRows.map((result) => (
            <li key={result.exam_id}>
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{result.exam_title}</p>
                  <p className="text-sm text-muted">{result.subject_name} · Submitted {new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }).format(new Date(result.submitted_at))}</p>
                </div>
                <p className="text-lg font-bold">{result.score_points} / {result.max_points}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
