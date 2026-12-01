"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { lagosInputToIso } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const createSchema = z.object({
  subject_id: z.uuid("Choose a subject."),
  title: z.string().trim().min(2, "Enter an exam title.").max(120),
  description: z.string().trim().max(1000),
  duration_minutes: z.coerce.number().int().min(1).max(300),
  opens_at: z.string(),
  closes_at: z.string(),
});

export async function createExam(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = createSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const opensAt = lagosInputToIso(parsed.data.opens_at);
  const closesAt = lagosInputToIso(parsed.data.closes_at);
  if (!opensAt || !closesAt || closesAt <= opensAt) {
    return { error: "Enter a valid exam schedule. The closing time must be after the opening time." };
  }
  await requirePermission("exams.manage");
  const supabase = await createClient();
  const { data: examId, error } = await supabase.rpc("create_exam", {
    p_subject: parsed.data.subject_id,
    p_title: parsed.data.title,
    p_description: parsed.data.description,
    p_duration_minutes: parsed.data.duration_minutes,
    p_opens_at: opensAt,
    p_closes_at: closesAt,
  });
  if (error || !examId) return { error: "The exam could not be created." };
  revalidatePath("/admin/exams");
  redirect(`/admin/exams/${examId}`);
}

const questionSchema = z.object({
  exam_id: z.uuid(),
  prompt: z.string().trim().min(2, "Enter the question.").max(2000),
  option_1: z.string().trim().min(1, "Enter all four options.").max(500),
  option_2: z.string().trim().min(1, "Enter all four options.").max(500),
  option_3: z.string().trim().min(1, "Enter all four options.").max(500),
  option_4: z.string().trim().min(1, "Enter all four options.").max(500),
  correct_option: z.enum(["1", "2", "3", "4"]),
  points: z.coerce.number().int().min(1).max(100),
});

export async function addExamQuestion(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = questionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await requirePermission("exams.manage");
  const supabase = await createClient();
  const { error } = await supabase.from("exam_questions").insert({
    exam_id: parsed.data.exam_id,
    prompt: parsed.data.prompt,
    options: [parsed.data.option_1, parsed.data.option_2, parsed.data.option_3, parsed.data.option_4],
    correct_option: Number(parsed.data.correct_option),
    points: parsed.data.points,
  });
  if (error) return { error: error.code === "42501" ? "Questions can only be added to draft exams." : "The question could not be saved." };
  revalidatePath(`/admin/exams/${parsed.data.exam_id}`);
  return { message: "Question added." };
}

export async function deleteExamQuestion(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ exam_id: z.uuid(), question_id: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  await requirePermission("exams.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("exam_questions").delete()
    .eq("id", parsed.data.question_id)
    .eq("exam_id", parsed.data.exam_id)
    .select("id");
  if (error || !data?.length) return { error: "The question could not be deleted. Only draft exam questions can be removed." };
  revalidatePath(`/admin/exams/${parsed.data.exam_id}`);
  return { message: "Question deleted." };
}

export async function publishExam(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(formData.get("exam_id"));
  if (!id.success) return { error: "Invalid request." };
  await requirePermission("exams.manage");
  const supabase = await createClient();
  const { error } = await supabase.rpc("publish_exam", { p_exam: id.data });
  if (error) {
    if (error.message.includes("questions required")) return { error: "Add at least one question before publishing." };
    return { error: "The exam could not be published." };
  }
  revalidatePath(`/admin/exams/${id.data}`);
  revalidatePath("/admin/exams");
  revalidatePath("/dashboard/exams");
  return { message: "Exam published and scheduled." };
}

export async function publishExamResults(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(formData.get("exam_id"));
  if (!id.success) return { error: "Invalid request." };
  await requirePermission("results.publish");
  const supabase = await createClient();
  const { error } = await supabase.rpc("publish_exam_results", { p_exam: id.data });
  if (error) {
    if (error.message.includes("exam still open")) return { error: "Results can only be published after the exam closes." };
    return { error: "The results could not be published." };
  }
  revalidatePath("/admin/results");
  revalidatePath("/dashboard/results");
  return { message: "Results published to students." };
}
