"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  name: z.string().trim().min(2, "Enter the name students should see.").max(80),
  headline: z.string().trim().max(120, "Keep the headline under 120 characters.").optional(),
  bio: z.string().trim().max(800, "Keep the bio under 800 characters.").optional(),
});

export async function saveProfile(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_tutor_profile", { p_name: d.name, p_headline: d.headline ?? "", p_bio: d.bio ?? "" });
  if (error) return { error: error.message.includes("forbidden") ? "Only tutors can edit this profile." : "Your profile could not be saved." };
  revalidatePath("/tutor/profile");
  revalidatePath("/tutors");
  return { message: "Saved. An administrator must approve it before it appears on the Meet your tutors page." };
}
