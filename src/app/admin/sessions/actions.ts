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

const errors = {
  forbidden: "You do not have permission.",
  conflict: "That clashes with another approved session for the same tutor or venue.",
  "meeting URL must use HTTPS": "Meeting links must use HTTPS.",
  "venue required": "Enter a venue before approving a physical session.",
  "link required": "Enter a meeting link before approving an online session.",
  "already started": "This session has already started.",
  "not proposed": "This session was already decided.",
  "reason required": "Enter a reason.",
  "not cancellable": "This session can no longer be cancelled.",
  "not editable": "This session can no longer be changed.",
  "invalid times": "The end time must be after the start time.",
};

const decideSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(500).optional(),
  venue: z.string().trim().max(120).optional(),
  url: z.union([z.literal(""), meetingUrlSchema]).optional(),
});

export async function decideSession(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = decideSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Check the meeting link. It must be a full web address." };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_session", {
    p_id: d.id,
    p_approve: d.decision === "approve",
    p_reason: d.reason || null,
    p_venue: d.venue || null,
    p_url: d.url ? getSafeMeetingUrl(d.url) : null,
  });
  if (error) return { error: rpcMessage(error.message, errors, "The decision could not be saved.") };
  revalidatePath("/admin/sessions");
  return { message: d.decision === "approve" ? "Session approved." : "Session rejected." };
}

const rescheduleSchema = z.object({
  id: z.uuid(),
  starts: z.string(),
  ends: z.string(),
  venue: z.string().trim().max(120).optional(),
  url: z.union([z.literal(""), meetingUrlSchema]).optional(),
});

export async function rescheduleSession(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = rescheduleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Check the details and try again." };
  const starts = lagosInputToIso(parsed.data.starts);
  const ends = lagosInputToIso(parsed.data.ends);
  if (!starts || !ends) return { error: "Enter valid start and end times." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reschedule_session", {
    p_id: parsed.data.id,
    p_starts: starts,
    p_ends: ends,
    p_venue: parsed.data.venue || null,
    p_url: parsed.data.url ? getSafeMeetingUrl(parsed.data.url) : null,
  });
  if (error) return { error: rpcMessage(error.message, errors, "The session could not be changed.") };
  revalidatePath("/admin/sessions");
  return { message: "Session updated." };
}

export async function cancelSessionAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ id: z.uuid(), reason: z.string().trim().min(3, "Enter a reason.").max(300) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_session", { p_id: parsed.data.id, p_reason: parsed.data.reason });
  if (error) return { error: rpcMessage(error.message, errors, "The session could not be cancelled.") };
  revalidatePath("/admin/sessions");
  revalidatePath("/tutor");
  return { message: "Session cancelled. Students are not notified until messaging is built." };
}
