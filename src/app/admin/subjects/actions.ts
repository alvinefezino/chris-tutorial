"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  id: z.uuid().optional(),
  code: z.string().trim().toUpperCase().min(2, "Enter a code.").max(10),
  name: z.string().trim().min(2, "Enter a name.").max(60),
  description: z.string().trim().max(300).optional(),
  levels: z.string().regex(/^\d{3}(,\d{3})*$/, "Levels look like 100 or 100,200."),
});

export async function saveSubject(_: ActionState, formData: FormData): Promise<ActionState> {
  const raw = Object.fromEntries(formData);
  const parsed = schema.safeParse({ ...raw, id: raw.id || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const row = {
    code: d.code,
    name: d.name,
    description: d.description || null,
    levels: d.levels.split(",").map(Number),
    is_available: formData.get("is_available") === "on",
    requires_approval: formData.get("requires_approval") === "on",
  };
  const supabase = await createClient();
  const { error } = d.id
    ? await supabase.from("subjects").update(row).eq("id", d.id)
    : await supabase.from("subjects").insert(row);
  if (error) {
    if (error.code === "23505") return { error: "That subject code already exists." };
    if (error.code === "42501") return { error: "You do not have permission to manage subjects." };
    return { error: "The subject could not be saved." };
  }
  revalidatePath("/admin/subjects");
  revalidatePath("/");
  return { message: "Saved." };
}
