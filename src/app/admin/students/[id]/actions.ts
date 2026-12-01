"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

export async function revokeIdTokens(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_student_tokens", { p_student: id.data });
  if (error) return { error: error.message.includes("forbidden") ? "You do not have permission." : "The codes could not be revoked." };
  revalidatePath(`/admin/students/${id.data}`);
  return { message: "All active ID codes revoked." };
}
