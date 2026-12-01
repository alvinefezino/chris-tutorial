"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lagosInputToIso } from "@/lib/dates";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  label: z.string().trim().min(2, "Enter a label.").max(80),
  subject_id: z.string().optional(),
  level: z.string().optional(),
  opens_at: z.string(),
  closes_at: z.string(),
  late_closes_at: z.string().optional(),
  late_fee_naira: z.coerce.number().min(0).max(1_000_000).default(0),
});

export async function createWindow(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const opens = lagosInputToIso(d.opens_at);
  const closes = lagosInputToIso(d.closes_at);
  const late = d.late_closes_at ? lagosInputToIso(d.late_closes_at) : null;
  if (!opens || !closes) return { error: "Enter valid open and close times." };
  if (closes <= opens) return { error: "The close time must be after the open time." };
  if (d.late_closes_at && (!late || late <= closes)) return { error: "Late registration must end after the normal close time." };

  const supabase = await createClient();
  const { error } = await supabase.from("registration_periods").insert({
    label: d.label,
    subject_id: d.subject_id || null,
    level: d.level ? Number(d.level) : null,
    opens_at: opens,
    closes_at: closes,
    late_closes_at: late,
    late_fee_kobo: Math.round(d.late_fee_naira * 100),
  });
  if (error) return { error: error.code === "42501" ? "You do not have permission." : "The window could not be saved." };
  revalidatePath("/admin/windows");
  return { message: "Window created." };
}

export async function deleteWindow(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.from("registration_periods").delete().eq("id", id.data);
  if (error) return { error: "The window could not be deleted." };
  revalidatePath("/admin/windows");
  return { message: "Window deleted." };
}
