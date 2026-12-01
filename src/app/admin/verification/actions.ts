"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  student: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(500).optional(),
});

export async function reviewVerification(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const { student, decision, reason } = parsed.data;
  if (decision === "reject" && !reason) return { error: "Enter a reason before rejecting." };

  // The database function re-checks the permission and writes the audit entry.
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_verification", {
    p_student: student,
    p_approve: decision === "approve",
    p_reason: reason ?? null,
  });
  if (error) {
    if (error.message.includes("forbidden")) return { error: "You do not have permission to review verifications." };
    if (error.message.includes("not pending")) return { error: "This application was already reviewed." };
    return { error: "The decision could not be saved. Try again." };
  }
  revalidatePath("/admin/verification");
  return { message: decision === "approve" ? "Student verified." : "Application rejected." };
}
