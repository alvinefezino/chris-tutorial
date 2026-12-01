"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isValidImage } from "@/lib/image-validation";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/app/(auth)/actions";

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name.").max(80),
  phone: z.string().trim().max(30, "Phone number must be 30 characters or fewer."),
  level: z.enum(["", "100", "200", "300", "400", "500", "600"]),
  student_type: z.enum(["regular", "carryover"]),
  department: z.string().trim().max(80, "Department must be 80 characters or fewer.")
    .refine((value) => value.length === 0 || value.length >= 2, "Enter at least 2 characters for your department."),
  programme: z.string().trim().max(80, "Programme must be 80 characters or fewer.")
    .refine((value) => value.length === 0 || value.length >= 2, "Enter at least 2 characters for your programme."),
  clear_photo: z.enum(["yes"]).optional(),
});

export async function saveStudentProfile(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const photoEntry = formData.get("photo");
  if (photoEntry !== null && !(photoEntry instanceof File)) return { error: "Invalid image upload." };
  if (parsed.data.clear_photo && photoEntry instanceof File && photoEntry.size > 0) {
    return { error: "Choose a new photo or remove the current photo, not both." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in again to continue." };
  const { data: isStudent, error: roleError } = await supabase.rpc("has_role", { k: "student" });
  if (roleError) return { error: "Your account permissions could not be verified." };
  if (!isStudent) return { error: "Only student accounts can edit this profile." };

  const { data: current, error: currentError } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", user.id)
    .maybeSingle();
  if (currentError || !current) return { error: "Your profile could not be loaded." };

  const department = parsed.data.department || null;
  const programme = parsed.data.programme || null;
  if ((department === null) !== (programme === null)) {
    return { error: "Enter both your department and programme, or leave both blank." };
  }

  let photoPath: string | null = null;
  if (photoEntry instanceof File && photoEntry.size > 0) {
    if (photoEntry.size > 5 * 1024 * 1024) return { error: "Choose an image smaller than 5 MB." };
    const bytes = new Uint8Array(await photoEntry.arrayBuffer());
    if (!isValidImage(photoEntry.type, bytes)) return { error: "Choose a valid JPEG, PNG, or WebP image." };

    photoPath = `${user.id}/profile`;
    const { error: uploadError } = await supabase.storage
      .from("student-photos")
      .upload(photoPath, bytes, { contentType: photoEntry.type, upsert: true, cacheControl: "3600" });
    if (uploadError) {
      return { error: "The photo could not be uploaded. Check that the student photo storage migration has been applied." };
    }
  }

  const { error } = await supabase.rpc("save_student_profile", {
    p_full_name: parsed.data.full_name,
    p_phone: parsed.data.phone,
    p_level: parsed.data.level ? Number(parsed.data.level) : null,
    p_department: department,
    p_programme: programme,
    p_is_carryover: parsed.data.student_type === "carryover",
    p_avatar_path: photoPath,
    p_clear_avatar: Boolean(parsed.data.clear_photo),
  });
  if (error) {
    if (error.message.includes("academic details locked")) {
      return { error: "Academic details are locked while verification is pending or complete." };
    }
    if (error.message.includes("name locked")) {
      return { error: "Your name is locked after verification is submitted. Contact support if it needs correction." };
    }
    if (error.message.includes("student role required")) return { error: "Only student accounts can edit this profile." };
    return { error: "Your profile could not be saved. Try again." };
  }

  let message = "Profile updated.";
  if (parsed.data.clear_photo && current.avatar_path) {
    const { error: removeError } = await supabase.storage.from("student-photos").remove([current.avatar_path]);
    if (removeError) message = "Profile updated, but the previous photo could not be removed from storage.";
  }

  revalidatePath("/dashboard/profile");
  revalidatePath("/dashboard/verification");
  revalidatePath("/dashboard/id");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/admin/students");
  revalidatePath("/admin/students/[id]", "page");
  return { message };
}
