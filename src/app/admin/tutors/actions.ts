"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { hasPermission } from "@/lib/auth";
import { isValidImage } from "@/lib/image-validation";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

export async function makeTutor(_: ActionState, formData: FormData): Promise<ActionState> {
  const email = z.email("Enter a valid email address.").safeParse(String(formData.get("email") ?? "").trim());
  if (!email.success) return { error: email.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("make_tutor", { p_email: email.data });
  if (error)
    return {
      error: rpcMessage(
        error.message,
        {
          forbidden: "You do not have permission to manage tutors.",
          "no account": "No active account uses that email. Ask the tutor to register first.",
          "student activity": "That account already has student registrations or bookings.",
        },
        "The tutor could not be created.",
      ),
    };
  revalidatePath("/admin/tutors");
  return { message: "Tutor role granted." };
}

const inviteSchema = z.object({
  name: z.string().trim().min(2, "Enter the tutor's name.").max(80),
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
});

export async function inviteTutor(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await hasPermission("tutors.manage"))) {
    return { error: "You do not have permission to manage tutors." };
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { error: "Tutor invitations are unavailable until the server has SUPABASE_SERVICE_ROLE_KEY configured." };
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
    data: { full_name: parsed.data.name },
    redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/set-password`,
  });
  if (inviteError || !invited.user) {
    return { error: "The invitation could not be sent. Check whether this email already has an account and use Grant tutor role if it does." };
  }

  const { error: roleError } = await supabase.rpc("make_tutor", { p_email: parsed.data.email });
  if (roleError) {
    const { error: cleanupError } = await admin.auth.admin.deleteUser(invited.user.id);
    if (cleanupError) {
      return { error: "The invite was sent, but the tutor role could not be assigned and the invited account could not be removed. Contact support before retrying." };
    }
    return {
      error: rpcMessage(
        roleError.message,
        { forbidden: "You do not have permission to manage tutors.", "student activity": "This email belongs to an account with student activity. Use a separate tutor email." },
        "The tutor role could not be assigned; the invitation was canceled.",
      ),
    };
  }

  revalidatePath("/admin/tutors");
  return { message: `Invitation sent to ${parsed.data.email}. The tutor can set a password from the email link.` };
}

export async function removeTutor(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_tutor", { p_user: id.data });
  if (error)
    return {
      error: rpcMessage(error.message, { "upcoming sessions": "This tutor has upcoming approved sessions. Cancel or reassign them first." }, "The tutor could not be removed."),
    };
  revalidatePath("/admin/tutors");
  return { message: "Tutor role removed." };
}

const assignSchema = z.object({ tutor: z.uuid(), subject: z.uuid() });

export async function assignSubject(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = assignSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Choose a subject." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("tutor_subjects")
    .upsert({ tutor_id: parsed.data.tutor, subject_id: parsed.data.subject }, { ignoreDuplicates: true });
  if (error) return { error: "The subject could not be assigned." };
  revalidatePath("/admin/tutors");
  return { message: "Subject assigned." };
}

export async function assignSubjectToTutors(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    subject: z.uuid(),
    tutors: z.array(z.uuid()).min(1, "Choose at least one tutor."),
  }).safeParse({
    subject: formData.get("subject"),
    tutors: formData.getAll("tutors"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const tutorIds = [...new Set(parsed.data.tutors)];
  const supabase = await createClient();
  const { error } = await supabase
    .from("tutor_subjects")
    .upsert(
      tutorIds.map((tutorId) => ({ tutor_id: tutorId, subject_id: parsed.data.subject })),
      { ignoreDuplicates: true },
    );
  if (error) return { error: "The subject could not be assigned to the selected tutors." };
  revalidatePath("/admin/tutors");
  revalidatePath("/tutors");
  return { message: `Subject assigned to ${tutorIds.length} tutor${tutorIds.length === 1 ? "" : "s"}.` };
}

export async function moveTutorOrder(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    tutor: z.uuid(),
    direction: z.enum(["up", "down"]),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid tutor placement request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("move_tutor_order", {
    p_user: parsed.data.tutor,
    p_direction: parsed.data.direction,
  });
  if (error) {
    return {
      error: rpcMessage(error.message, {
        forbidden: "You do not have permission to arrange tutors.",
        "not a tutor": "That account is no longer a tutor.",
        "invalid direction": "Choose whether to move the tutor up or down.",
      }, "The tutor placement could not be changed."),
    };
  }
  revalidatePath("/admin/tutors");
  revalidatePath("/tutors");
  return { message: `Tutor moved ${parsed.data.direction}.` };
}

export async function unassignSubject(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = assignSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("tutor_subjects")
    .delete()
    .eq("tutor_id", parsed.data.tutor)
    .eq("subject_id", parsed.data.subject);
  if (error) return { error: "The subject could not be removed." };
  revalidatePath("/admin/tutors");
  return { message: "Subject removed." };
}

const adminProfileSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(2).max(80),
  headline: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(800).optional(),
  publish: z.enum(["yes", "no"]),
});

export async function saveTutorProfileAsAdmin(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = adminProfileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await hasPermission("tutors.manage"))) return { error: "You do not have permission to manage tutors." };
  const d = parsed.data;
  const supabase = await createClient();
  const { data: currentProfile, error: profileError } = await supabase
    .from("tutor_profiles")
    .select("photo_path")
    .eq("user_id", d.id)
    .maybeSingle();
  if (profileError) return { error: "The current tutor profile could not be loaded." };

  const photoEntry = formData.get("photo");
  let photoPath = currentProfile?.photo_path ?? null;
  if (photoEntry instanceof File && photoEntry.size > 0) {
    if (photoEntry.size > 5 * 1024 * 1024) return { error: "Choose an image smaller than 5 MB." };
    const bytes = new Uint8Array(await photoEntry.arrayBuffer());
    if (!isValidImage(photoEntry.type, bytes)) return { error: "Choose a valid JPEG, PNG, or WebP image." };

    photoPath = `${d.id}/profile`;
    const { error: uploadError } = await supabase.storage
      .from("tutor-photos")
      .upload(photoPath, bytes, { contentType: photoEntry.type, upsert: true, cacheControl: "3600" });
    if (uploadError) {
      const message = uploadError.message.toLowerCase();
      if (message.includes("bucket not found") || message.includes("bucket does not exist")) {
        return { error: "Tutor photo storage is missing. Apply supabase/migrations/20261122000010_tutor_photos.sql to Supabase, then try again." };
      }
      if (message.includes("row-level security") || message.includes("permission denied")) {
        console.error("Supabase denied a tutor photo upload:", uploadError.message);
        return { error: "Supabase denied the photo upload. Apply supabase/migrations/20261206000023_tutor_photo_upsert_policy.sql and confirm your account has tutor-management permission." };
      }
      return { error: `The tutor photo could not be uploaded: ${uploadError.message}` };
    }
  } else if (photoEntry !== null && !(photoEntry instanceof File)) {
    return { error: "Invalid image upload." };
  }

  const { error } = await supabase.rpc("save_tutor_profile_admin", {
    p_user: d.id,
    p_name: d.name,
    p_headline: d.headline ?? "",
    p_bio: d.bio ?? "",
    p_photo_path: photoPath,
    p_published: d.publish === "yes",
  });
  if (error) return { error: rpcMessage(error.message, { forbidden: "You do not have permission.", "profile incomplete": "Add at least 10 characters to the bio before publishing." }, "The tutor profile could not be saved.") };
  revalidatePath("/admin/tutors");
  revalidatePath("/tutors");
  return { message: d.publish === "yes" ? "Tutor profile saved and published." : "Tutor profile saved and hidden." };
}

export async function setTutorPublished(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ id: z.uuid(), publish: z.enum(["yes", "no"]) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_tutor_published", { p_user: parsed.data.id, p_published: parsed.data.publish === "yes" });
  if (error)
    return {
      error: rpcMessage(
        error.message,
        { "profile incomplete": "The tutor must add a name and a short bio first.", "no profile": "This tutor has not written a profile yet.", forbidden: "You do not have permission." },
        "The change could not be saved.",
      ),
    };
  revalidatePath("/admin/tutors");
  revalidatePath("/tutors");
  return { message: parsed.data.publish === "yes" ? "Now visible on the Meet your tutors page." : "Hidden from the public page." };
}
