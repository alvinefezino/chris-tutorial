"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({ subject: z.uuid() });

const messages: Record<string, string> = {
  "not verified": "You must be a verified student before registering.",
  "subject unavailable": "This subject is not open for registration.",
  "not eligible": "This subject is not available for your level.",
  "window closed": "Registration for this subject is closed. Contact support to ask for an extension.",
  "already registered": "You are already registered for this subject.",
};

export async function registerSubject(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_subject", { p_subject: parsed.data.subject });
  if (error) {
    const known = Object.keys(messages).find((k) => error.message.includes(k));
    return { error: known ? messages[known] : "We could not register this subject. Try again." };
  }
  revalidatePath("/dashboard/subjects");
  return { message: data === "approved" ? "Registered." : "Submitted. Staff must approve this registration." };
}

export async function withdrawSubject(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_subject", { p_subject: parsed.data.subject });
  if (error) return { error: "We could not withdraw this registration." };
  revalidatePath("/dashboard/subjects");
  return { message: "Registration withdrawn." };
}
