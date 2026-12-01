"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

export async function confirmManualPayment(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid transfer submission." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirm_manual_payment", { p_submission: id.data });
  if (error) {
    return {
      error: rpcMessage(error.message, {
        forbidden: "You do not have permission to confirm transfers.",
        "submission not found": "This transfer is no longer waiting for review.",
        "payment is not confirmable": "The payment is no longer awaiting confirmation.",
      }, "The transfer could not be confirmed."),
    };
  }
  revalidatePath("/admin/payments");
  revalidatePath("/dashboard/finance");
  return { message: "Transfer confirmed and subscription activated." };
}

export async function rejectManualPayment(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    id: z.uuid(),
    reason: z.string().trim().min(5, "Enter a reason for rejecting this transfer.").max(500),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_manual_payment", {
    p_submission: parsed.data.id,
    p_reason: parsed.data.reason,
  });
  if (error) {
    return {
      error: rpcMessage(error.message, {
        forbidden: "You do not have permission to reject transfers.",
        "reason required": "Enter a reason for rejecting this transfer.",
        "submission not found": "This transfer is no longer waiting for review.",
      }, "The transfer could not be rejected."),
    };
  }
  revalidatePath("/admin/payments");
  return { message: "Transfer rejected." };
}

export async function markStalePayments(): Promise<ActionState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("abandon_stale_bank_transfers", { p_hours: 24 });
  if (error) return { error: rpcMessage(error.message, { forbidden: "You do not have permission." }, "Old pending bank transfers could not be marked as not completed.") };
  revalidatePath("/admin/payments");
  return { message: `${data ?? 0} pending payments marked as not completed.` };
}
