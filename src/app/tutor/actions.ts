"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lagosInputToIso } from "@/lib/dates";
import { getSafeMeetingUrl } from "@/lib/meeting-url";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

const meetingUrlSchema = z.string().trim().refine(
  (value) => getSafeMeetingUrl(value) !== null,
  "Meeting links must be full HTTPS addresses.",
);

const schema = z.object({
  subject: z.uuid("Choose a subject."),
  title: z.string().trim().min(3, "Enter a title.").max(120),
  starts: z.string(),
  ends: z.string(),
  mode: z.enum(["physical", "online"]),
  venue: z.string().trim().max(120).optional(),
  url: z.union([z.literal(""), meetingUrlSchema]).optional(),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1.").max(2000),
});

export async function proposeSession(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const starts = lagosInputToIso(d.starts);
  const ends = lagosInputToIso(d.ends);
  if (!starts || !ends) return { error: "Enter valid start and end times." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("propose_session", {
    p_subject: d.subject,
    p_title: d.title,
    p_starts: starts,
    p_ends: ends,
    p_mode: d.mode,
    p_venue: d.venue || null,
    p_url: d.url ? getSafeMeetingUrl(d.url) : null,
    p_capacity: d.capacity,
    p_compulsory: formData.get("compulsory") === "on",
  });
  if (error)
    return {
      error: rpcMessage(
        error.message,
        {
          "not assigned": "You are not assigned to that subject. Ask an administrator.",
          "in the future": "The session must start in the future.",
          "invalid times": "The end time must be after the start time.",
          forbidden: "Only tutors can propose sessions.",
        },
        "The proposal could not be saved.",
      ),
    };
  revalidatePath("/tutor");
  return { message: "Proposal sent for approval." };
}

export async function cancelOwnSession(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ id: z.uuid(), reason: z.string().trim().min(3, "Enter a reason.").max(300) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_session", { p_id: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return { error: "This session could not be cancelled." };
  revalidatePath("/tutor");
  return { message: "Session cancelled." };
}
