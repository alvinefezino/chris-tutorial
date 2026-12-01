"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2, "Enter a name.").max(80),
  description: z.string().trim().max(300).optional(),
  kind: z.enum(["single", "multiple", "bundle", "custom"]),
  pricing: z.enum(["fixed", "per_subject"]),
  price_naira: z.coerce.number().positive("Enter a price above zero.").max(10_000_000),
  discount_percent: z.coerce.number().int().min(0).max(100),
  duration_days: z.coerce.number().int().min(1, "Duration must be at least 1 day.").max(366),
  levels: z.string().trim().regex(/^(\d{3}(,\d{3})*)?$/, "Levels look like 100 or 100,200. Leave blank for all.").optional(),
});

export async function savePackage(_: ActionState, formData: FormData): Promise<ActionState> {
  const raw = Object.fromEntries(formData);
  const parsed = schema.safeParse({ ...raw, id: raw.id || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const subjectIds = formData.getAll("subjects").map(String).filter((s) => z.uuid().safeParse(s).success);
  if (subjectIds.length === 0) return { error: "Choose at least one subject." };
  if (d.kind === "single" && subjectIds.length !== 1) return { error: "A single-subject package has exactly one subject." };

  const row = {
    name: d.name,
    description: d.description || null,
    kind: d.kind,
    pricing: d.pricing,
    price_kobo: Math.round(d.price_naira * 100),
    discount_percent: d.discount_percent,
    duration_days: d.duration_days,
    levels: d.levels ? d.levels.split(",").map(Number) : null,
    carryover_only: formData.get("carryover_only") === "on",
    is_available: formData.get("is_available") === "on",
  };

  const supabase = await createClient();
  let id = d.id;
  if (id) {
    const { error } = await supabase.from("packages").update(row).eq("id", id);
    if (error) return { error: error.code === "42501" ? "You do not have permission." : "The package could not be saved." };
  } else {
    const { data, error } = await supabase.from("packages").insert(row).select("id").single();
    if (error || !data) return { error: error?.code === "42501" ? "You do not have permission." : "The package could not be saved." };
    id = data.id;
  }

  const { data: current } = await supabase.from("package_subjects").select("subject_id").eq("package_id", id);
  const have = new Set((current ?? []).map((r) => r.subject_id));
  const remove = [...have].filter((s) => !subjectIds.includes(s));
  const add = subjectIds.filter((s) => !have.has(s));
  if (remove.length) await supabase.from("package_subjects").delete().eq("package_id", id).in("subject_id", remove);
  if (add.length) {
    const { error } = await supabase.from("package_subjects").insert(add.map((subject_id) => ({ package_id: id, subject_id })));
    if (error) return { error: "The package was saved but its subjects could not be updated. Open it and save again." };
  }
  revalidatePath("/admin/packages");
  revalidatePath("/");
  return { message: "Saved." };
}
