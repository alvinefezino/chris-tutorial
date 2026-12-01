"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

const decisionSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).optional(),
});

export async function decideRefund(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = decisionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const { id, decision, note } = parsed.data;
  if (decision === "reject" && !note) return { error: "Enter a reason before rejecting." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_refund", { p_id: id, p_approve: decision === "approve", p_note: note || null });
  if (error)
    return {
      error: rpcMessage(error.message, { forbidden: "You do not have permission to process refunds.", "not requested": "This request was already decided." }, "The decision could not be saved."),
    };
  revalidatePath("/admin/refunds");
  return { message: decision === "reject" ? "Refund rejected." : "Refund approved. Send the refund manually, then record its transfer reference." };
}

export async function markRefundProcessed(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    id: z.uuid(),
    external_reference: z.string().trim().min(4, "Enter the bank transfer reference.").max(120),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("settle_refund", {
    p_id: parsed.data.id,
    p_result: "processed",
    p_external_reference: parsed.data.external_reference,
    p_note: null,
  });
  if (error) {
    return {
      error: rpcMessage(error.message, { forbidden: "You do not have permission to process refunds.", "not settleable": "This refund is not ready to be marked complete." }, "The refund completion could not be recorded."),
    };
  }
  revalidatePath("/admin/refunds");
  return { message: "Manual refund recorded." };
}
