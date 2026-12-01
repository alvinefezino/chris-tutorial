import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { getRoles, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ExamAttempt } from "../exam-attempt";

export const metadata: Metadata = { title: "Exam Terminal" };

export default async function TakeExamPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const roles = await getRoles();
  if (!roles.includes("student")) redirect("/dashboard");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) redirect("/dashboard/exams?error=unavailable");

  const supabase = await createClient();
  const { data: attemptRows, error: startError } = await supabase.rpc("start_exam", { p_exam: id });
  if (startError || !attemptRows?.[0]) {
    const message = startError?.message ?? "";
    const reason = message.includes("not verified") ? "verified"
      : message.includes("not registered") ? "registered"
      : message.includes("subscription required") ? "subscription"
      : message.includes("outside exam window") ? "window"
      : "unavailable";
    redirect(`/dashboard/exams?error=${reason}`);
  }
  const attempt = attemptRows[0];
  if (attempt.submitted_at) redirect("/dashboard/exams?submitted=1");

  const [{ data: exam }, { data: questions, error: questionsError }] = await Promise.all([
    supabase.from("exams").select("title, description, duration_minutes").eq("id", id).maybeSingle(),
    supabase.rpc("get_exam_questions", { p_attempt: attempt.attempt_id }),
  ]);
  if (questionsError?.message.includes("attempt expired") || questionsError?.message.includes("attempt submitted")) {
    redirect("/dashboard/exams?submitted=1");
  }
  if (questionsError || !exam || !questions?.length) {
    throw new Error("The exam questions could not be loaded.");
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">{exam.title}</h1>
        <p className="mt-1 text-sm text-muted">{exam.duration_minutes} minutes · {questions.length} questions</p>
      </header>
      {exam.description ? <Card><p className="whitespace-pre-wrap">{exam.description}</p></Card> : null}
      <p className="rounded-control bg-warning-bg px-3 py-2 text-sm font-semibold text-warning">
        You have one attempt. Your answers save automatically, and the exam submits when time expires.
      </p>
      <ExamAttempt attemptId={attempt.attempt_id} deadlineAt={attempt.deadline_at} questions={questions} />
    </div>
  );
}
