"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const uuid = z.uuid();

export async function saveExamAnswer(attemptId: string, questionId: string, option: number): Promise<ActionState> {
  const parsed = z.object({ attemptId: uuid, questionId: uuid, option: z.number().int().min(1).max(6) })
    .safeParse({ attemptId, questionId, option });
  if (!parsed.success) return { error: "That answer could not be saved." };

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Sign in again to continue your exam." };
  const { error } = await supabase.rpc("save_exam_answer", {
    p_attempt: parsed.data.attemptId,
    p_question: parsed.data.questionId,
    p_option: parsed.data.option,
  });
  if (error) {
    if (error.message.includes("attempt expired")) return { error: "Time is up. Submit your exam to finish." };
    if (error.message.includes("attempt submitted")) return { error: "This exam has already been submitted." };
    return { error: "Your answer could not be saved. Check your connection and try again." };
  }
  return { message: "Answer saved." };
}

export async function submitExamAttempt(_: ActionState, formData: FormData): Promise<ActionState> {
  const attemptId = uuid.safeParse(formData.get("attempt_id"));
  if (!attemptId.success) return { error: "Invalid exam attempt." };
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Sign in again to submit your exam." };
  const { error } = await supabase.rpc("submit_exam", { p_attempt: attemptId.data });
  if (error) {
    if (error.message.includes("attempt not found")) return { error: "This exam attempt could not be found." };
    return { error: "Your exam could not be submitted. Try again." };
  }
  revalidatePath("/dashboard/exams");
  revalidatePath("/dashboard/results");
  return { message: "Your answers have been submitted. Results will be available after they are published." };
}
