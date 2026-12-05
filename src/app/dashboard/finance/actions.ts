"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { imageExtension, isValidImage } from "@/lib/image-validation";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

const checkoutSchema = z.object({ package: z.uuid() });

export async function startCheckout(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = checkoutSchema.safeParse({ package: formData.get("package") });
  if (!parsed.success) return { error: "Invalid request." };
  const subjects = formData.getAll("subjects").map(String).filter((s) => z.uuid().safeParse(s).success);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("initialize_bank_transfer_checkout", {
    p_package: parsed.data.package,
    p_subjects: subjects.length ? subjects : null,
  });
  if (error) {
    return {
      error: rpcMessage(
        error.message,
        {
          "not verified": "You must be a verified student to pay.",
          unavailable: "This package is not available.",
          "not eligible": "This package is not available for your student type.",
          "no subjects": "Choose at least one subject.",
          "subject not in package": "One of the chosen subjects is not part of this package.",
          "not registered": "You must be registered and approved for every subject in the package first.",
          "bank details not configured": "Bank transfer details are not set up yet. Contact an administrator.",
        },
        "We could not start the payment. Try again.",
      ),
    };
  }
  const row = (data as { payment_id: string }[] | null)?.[0];
  if (!row) return { error: "We could not start the payment. Try again." };
  redirect(`/dashboard/finance/transfer/${row.payment_id}`);
}

export async function submitManualPayment(_: ActionState, formData: FormData): Promise<ActionState> {
  const paymentId = z.uuid().safeParse(formData.get("payment"));
  const transferReference = z.string().trim().min(4, "Enter the bank transfer reference.").max(120).safeParse(formData.get("transfer_reference"));
  const proof = formData.get("proof");
  if (!paymentId.success || !transferReference.success) return { error: "Enter a valid payment reference and transfer reference." };
  if (!(proof instanceof File) || proof.size === 0) return { error: "Upload an image of your transfer receipt." };
  if (proof.size > 5 * 1024 * 1024) return { error: "Choose an image smaller than 5 MB." };

  const bytes = new Uint8Array(await proof.arrayBuffer());
  const extension = imageExtension(proof.type);
  if (!extension || !isValidImage(proof.type, bytes)) return { error: "Choose a valid JPEG, PNG, or WebP receipt image." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in again to continue." };

  const proofPath = `${user.id}/${paymentId.data}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from("payment-proofs")
    .upload(proofPath, bytes, { contentType: proof.type, upsert: false, cacheControl: "3600" });
  if (uploadError) return { error: "The receipt image could not be uploaded. Check that the bank-transfer migration has been applied." };

  const { error } = await supabase.rpc("submit_manual_payment", {
    p_payment: paymentId.data,
    p_transfer_reference: transferReference.data,
    p_proof_path: proofPath,
  });
  if (error) {
    const { error: cleanupError } = await supabase.storage.from("payment-proofs").remove([proofPath]);
    if (cleanupError) return { error: "The transfer report could not be saved, and its uploaded receipt could not be removed. Contact support." };
    return {
      error: rpcMessage(
        error.message,
        {
          "payment not found": "This payment could not be found.",
          "payment is not pending": "This payment is no longer awaiting a transfer.",
          "proof image not found": "The uploaded receipt could not be verified. Please try again.",
          "transfer reference already used": "That transfer reference has already been submitted.",
          "submission is already open": "A transfer report is already awaiting review for this payment.",
        },
        "The transfer report could not be submitted.",
      ),
    };
  }

  revalidatePath("/dashboard/finance");
  revalidatePath("/dashboard", "page");
  revalidatePath(`/dashboard/finance/transfer/${paymentId.data}`);
  return { message: "Transfer details submitted. Staff will review the receipt before activating your subscription." };
}

export async function requestRefund(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ payment: z.uuid(), reason: z.string().trim().min(5, "Explain the reason in a few words.").max(500) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_refund", { p_payment: parsed.data.payment, p_reason: parsed.data.reason });
  if (error)
    return {
      error: rpcMessage(
        error.message,
        {
          "window passed": "The refund window for this payment has passed.",
          "already requested": "A refund request already exists for this payment.",
          "not paid": "Only successful payments can be refunded.",
        },
        "The refund request could not be sent.",
      ),
    };
  revalidatePath("/dashboard/finance");
  return { message: "Refund request sent. Staff will review it." };
}
