"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasPermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getWhatsAppGroupUrl } from "@/lib/whatsapp";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  whatsapp_group_link: z.string().trim().max(300).refine(
    (value) => value === "" || getWhatsAppGroupUrl(value) !== null,
    "Enter a valid HTTPS WhatsApp group invite link.",
  ),
});

export async function saveWhatsAppGroupLink(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await hasPermission("admin.actions"))) {
    return { error: "You do not have permission to change the WhatsApp group link." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("settings").upsert({
    key: "whatsapp.group_link",
    value: parsed.data.whatsapp_group_link,
    description: "WhatsApp group invite shown to students after submitting a fee receipt",
  }, { onConflict: "key" });
  if (error) return { error: "The WhatsApp group link could not be saved." };

  revalidatePath("/admin/website");
  revalidatePath("/dashboard", "page");
  return { message: parsed.data.whatsapp_group_link ? "WhatsApp group link saved." : "WhatsApp group link cleared." };
}
