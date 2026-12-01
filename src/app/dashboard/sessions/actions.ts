"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

const idSchema = z.object({ session: z.uuid() });

export async function bookSession(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = idSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("book_session", { p_session: parsed.data.session });
  if (error)
    return {
      error: rpcMessage(
        error.message,
        {
          "not verified": "You must be a verified student to book.",
          "not registered": "Register for this subject and wait for approval first.",
          "subscription required": "You need an active subscription for this subject. Open the Finance Centre to subscribe or renew.",
          unavailable: "This session is not open for booking.",
          started: "This session has already started.",
          "already booked": "You already have a place or a waiting list spot.",
        },
        "The booking could not be made.",
      ),
    };
  revalidatePath("/dashboard/sessions");
  return { message: data === "booked" ? "Booked." : "The session is full. You are on the waiting list." };
}

export async function cancelBooking(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = idSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_booking", { p_session: parsed.data.session });
  if (error)
    return {
      error: rpcMessage(
        error.message,
        {
          compulsory: "This session is compulsory. Contact support if you cannot attend.",
          "too late": "It is too close to the start time to cancel online. Contact your tutor.",
        },
        "The booking could not be cancelled.",
      ),
    };
  revalidatePath("/dashboard/sessions");
  return { message: "Booking cancelled." };
}

const checkinSchema = z.object({ session: z.uuid(), code: z.string().trim().regex(/^\d{6}$/, "The code has 6 digits.") });

export async function checkIn(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = checkinSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_in", { p_session: parsed.data.session, p_code: parsed.data.code });
  if (error) return { error: "Check-in failed. Try again." };
  const messages: Record<string, string> = {
    present: "You are checked in.",
    late: "You are checked in and marked late.",
    already: "You are already checked in.",
  };
  const errors: Record<string, string> = {
    bad_code: "That code is not correct.",
    locked: "Too many wrong codes. Ask your tutor to mark your attendance.",
    window_closed: "Check-in is not open right now.",
    not_open: "Your tutor has not opened check-in yet.",
    not_booked: "You need a confirmed booking to check in.",
    unavailable: "This session is not available.",
  };
  revalidatePath("/dashboard/sessions");
  revalidatePath("/dashboard/attendance");
  if (data && messages[data]) return { message: messages[data] };
  return { error: errors[data as string] ?? "Check-in failed. Try again." };
}
