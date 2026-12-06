"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getPostLoginDestination } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "../actions";

const schema = z.object({
  password: z.string().min(10, "Use at least 10 characters for your password."),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  path: ["confirmPassword"],
  message: "The passwords do not match.",
});

export async function setPassword(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return { error: "This setup link is no longer active. Ask an administrator to send another invitation." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "Your password could not be set. Try again or ask an administrator to resend the invitation." };
  const destination = await getPostLoginDestination(supabase, user.id);
  if ("error" in destination) return { error: destination.error };
  redirect(destination.destination);
}
