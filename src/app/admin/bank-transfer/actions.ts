"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  bank_name: z.string().trim().min(2).max(80),
  account_name: z.string().trim().min(2).max(100),
  account_number: z.string().trim().regex(/^\d{6,20}$/, "Enter an account number containing 6 to 20 digits."),
});

export async function saveBankTransferDetails(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await hasPermission("admin.actions"))) return { error: "You do not have permission to change bank details." };

  const supabase = await createClient();
  const { error } = await supabase.from("settings").upsert([
    { key: "bank_transfer.bank_name", value: parsed.data.bank_name, description: "Bank shown for student transfers" },
    { key: "bank_transfer.account_name", value: parsed.data.account_name, description: "Account name shown for student transfers" },
    { key: "bank_transfer.account_number", value: parsed.data.account_number, description: "Account number shown for student transfers" },
  ], { onConflict: "key" });
  if (error) return { error: "Bank transfer details could not be saved." };

  revalidatePath("/admin/bank-transfer");
  revalidatePath("/dashboard/finance");
  return { message: "Bank transfer details saved." };
}
