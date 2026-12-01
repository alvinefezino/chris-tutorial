"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

export async function openCheckin(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("open_checkin", { p_session: id.data });
  if (error) return { error: "The check-in code could not be generated." };
  revalidatePath(`/tutor/sessions/${id.data}`);
  return { message: "New code generated." };
}

const markSchema = z.object({
  session: z.uuid(),
  student: z.uuid(),
  status: z.enum(["present", "late", "absent", "excused"]),
  reason: z.string().trim().max(300).optional(),
});

export async function markAttendance(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = markSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_attendance", {
    p_session: d.session,
    p_student: d.student,
    p_status: d.status,
    p_reason: d.reason || null,
  });
  if (error)
    return {
      error: rpcMessage(
        error.message,
        { "reason required": "Changing an existing record needs a reason.", "not booked": "This student has no confirmed booking.", forbidden: "You cannot edit this session." },
        "The record could not be saved.",
      ),
    };
  revalidatePath(`/tutor/sessions/${d.session}`);
  return { message: "Saved." };
}
