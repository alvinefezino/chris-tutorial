"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  level: z.enum(["100", "200", "300", "400", "500", "600"]),
  student_type: z.enum(["regular", "carryover"]),
  department: z.string().trim().min(2, "Enter your department.").max(80),
  programme: z.string().trim().min(2, "Enter your programme.").max(80),
  matric: z
    .string()
    .trim()
    .min(3, "Enter your matriculation number.")
    .max(30, "That matriculation number is too long.")
    .regex(/^[A-Za-z0-9/\-]+$/, "Use letters, numbers, / and - only."),
});

export async function submitVerification(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in again to continue." };

  const { error: detailsError } = await supabase.rpc("save_student_profile", {
    p_full_name: null,
    p_phone: null,
    p_level: Number(parsed.data.level),
    p_department: parsed.data.department,
    p_programme: parsed.data.programme,
    p_is_carryover: parsed.data.student_type === "carryover",
    p_avatar_path: null,
    p_clear_avatar: false,
  });
  if (detailsError) {
    if (detailsError.message.includes("academic details locked")) {
      return { error: "Academic details are locked while verification is pending or complete." };
    }
    return { error: "We could not save your academic details. Try again." };
  }

  const { error } = await supabase.rpc("submit_verification", { p_matric: parsed.data.matric });
  if (error) {
    if (error.message.includes("already")) return { error: "Your verification is already submitted or complete." };
    if (error.code === "23505") return { error: "That matriculation number is already in use. Contact support." };
    return { error: "We could not submit your details. Try again." };
  }
  revalidatePath("/dashboard", "layout");
  return { message: "Submitted. Staff will review your details." };
}
