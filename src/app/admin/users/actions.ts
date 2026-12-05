"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getUser, hasPermission } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  id: z.uuid(),
  active: z.enum(["true", "false"]),
});

const accountErrorMessage = (message: string) => rpcMessage(
  message,
  {
    forbidden: "You do not have permission to manage this account.",
    "cannot manage own account": "You cannot change your own account.",
    "unsupported account": "Only student and tutor accounts can be managed here.",
    "account not found": "The account could not be found.",
    "invalid request": "The request is invalid.",
  },
  "Account access could not be updated.",
);

export async function setAccountActive(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };

  const user = await getUser();
  if (!user) return { error: "Sign in again before changing account access." };
  if (user.id === parsed.data.id) return { error: "You cannot change your own account." };

  const [canManageStudents, canManageTutors] = await Promise.all([
    hasPermission("records.write"),
    hasPermission("tutors.manage"),
  ]);
  if (!canManageStudents && !canManageTutors) {
    return { error: "You do not have permission to manage user accounts." };
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: "Account access changes require SUPABASE_SERVICE_ROLE_KEY on the server." };
  }

  const isActive = parsed.data.active === "true";
  const admin = createAdminClient();
  const supabase = await createClient();
  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("is_active")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (targetError) return { error: "The account status could not be loaded." };
  if (!target) return { error: "The account could not be found." };
  if (target.is_active === isActive) {
    return { message: isActive ? "This account is already active." : "This account is already deactivated." };
  }

  const { error: statusError } = await supabase.rpc("set_account_active", {
    p_user: parsed.data.id,
    p_active: isActive,
  });
  if (statusError) return { error: accountErrorMessage(statusError.message) };

  const { error: authError } = await admin.auth.admin.updateUserById(parsed.data.id, {
    ban_duration: isActive ? "none" : "876000h",
  });
  if (authError) {
    console.error("Supabase account access update failed", {
      code: authError.code ?? "unknown",
      status: authError.status ?? null,
    });
    const { error: rollbackError } = await supabase.rpc("set_account_active", {
      p_user: parsed.data.id,
      p_active: !isActive,
    });
    if (rollbackError) {
      return { error: "Account access changed partially and could not be rolled back. Contact support before trying again." };
    }
    return { error: isActive
      ? "The account was not reactivated because sign-in access could not be restored."
      : "The account was not deactivated because sign-in could not be blocked." };
  }

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${parsed.data.id}`);
  revalidatePath("/admin/tutors");
  revalidatePath("/tutors");
  return { message: isActive
    ? "Account reactivated. Sign-in access has been restored."
    : "Account deactivated. Sign-in is blocked; student, tutor, and payment history is retained." };
}
