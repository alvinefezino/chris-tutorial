"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  hero_title: z.string().trim().min(2).max(200),
  hero_description: z.string().trim().max(500),
  about_title: z.string().trim().max(150),
  about_text: z.string().trim().min(10).max(1000),
  how_title: z.string().trim().max(150),
  how_steps: z.string().trim().max(2000),
  support_email: z.string().trim().max(200),
  support_phone: z.string().trim().max(50),
  support_text: z.string().trim().max(500),
});

export async function saveWebsiteContent(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const steps = parsed.data.how_steps
    .split("\n")
    .map((step) => step.trim())
    .filter(Boolean);
  if (steps.length === 0) return { error: "Enter at least one setup step." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_site_content", {
    p_hero_title: parsed.data.hero_title,
    p_hero_description: parsed.data.hero_description,
    p_about_title: parsed.data.about_title,
    p_about_text: parsed.data.about_text,
    p_how_title: parsed.data.how_title,
    p_how_steps: steps,
    p_support_email: parsed.data.support_email,
    p_support_phone: parsed.data.support_phone,
    p_support_text: parsed.data.support_text,
  });

  if (error) return { error: rpcMessage(error.message, { forbidden: "Only the super administrator can edit website content." }, "Website content could not be saved.") };
  revalidatePath("/");
  revalidatePath("/admin/website");
  return { message: "Main website content saved." };
}
