"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lagosInputToIso } from "@/lib/dates";
import type { ActionState } from "@/app/(auth)/actions";

const decideSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(500).optional(),
});

export async function decideRegistration(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = decideSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const { id, decision, reason } = parsed.data;
  if (decision === "reject" && !reason) return { error: "Enter a reason before rejecting." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_registration", {
    p_id: id,
    p_approve: decision === "approve",
    p_reason: reason ?? null,
  });
  if (error) {
    if (error.message.includes("forbidden")) return { error: "You do not have permission." };
    if (error.message.includes("not pending")) return { error: "This registration was already decided." };
    return { error: "The decision could not be saved." };
  }
  revalidatePath("/admin/registrations");
  return { message: decision === "approve" ? "Approved." : "Rejected." };
}

const extSchema = z.object({
  student: z.uuid(),
  subject: z.uuid(),
  until: z.string(),
  reason: z.string().trim().min(3, "Enter a reason.").max(300),
});

export async function grantExtension(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = extSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const until = lagosInputToIso(parsed.data.until);
  if (!until) return { error: "Enter a valid end time." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("grant_extension", {
    p_student: parsed.data.student,
    p_subject: parsed.data.subject,
    p_until: until,
    p_reason: parsed.data.reason,
  });
  if (error) {
    if (error.message.includes("future")) return { error: "The end time must be in the future." };
    if (error.message.includes("forbidden")) return { error: "You do not have permission." };
    return { error: "The extension could not be saved." };
  }
  revalidatePath("/admin/students");
  return { message: "Extension granted." };
}
