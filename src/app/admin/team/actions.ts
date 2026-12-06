"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rpcMessage } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

const memberSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Enter a name.").max(80),
  role_title: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(800).optional(),
  photo_url: z.string().trim().max(500).optional(),
  sort_order: z.coerce.number().int().min(0).max(9999),
  published: z.enum(["yes", "no"]),
});

export async function saveTeamMember(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_team_member", {
    p_id: d.id && d.id.length > 0 ? d.id : null,
    p_name: d.name,
    p_role_title: d.role_title ?? "",
    p_bio: d.bio ?? "",
    p_photo_url: d.photo_url ?? "",
    p_sort_order: d.sort_order,
    p_published: d.published === "yes",
  });
  if (error) return { error: rpcMessage(error.message, { forbidden: "You do not have permission." }, "The team member could not be saved.") };
  revalidatePath("/admin/team");
  revalidatePath("/team");
  return { message: d.published === "yes" ? "Team member saved and published." : "Team member saved as hidden." };
}

export async function deleteTeamMember(_: ActionState, formData: FormData): Promise<ActionState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Invalid request." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_team_member", { p_id: id.data });
  if (error) return { error: rpcMessage(error.message, { forbidden: "You do not have permission." }, "The team member could not be deleted.") };
  revalidatePath("/admin/team");
  revalidatePath("/team");
  return { message: "Team member deleted." };
}

export async function moveTeamMemberOrder(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    id: z.uuid(),
    direction: z.enum(["up", "down"]),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Invalid team member placement request." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("move_team_member_order", {
    p_id: parsed.data.id,
    p_direction: parsed.data.direction,
  });
  if (error) {
    return {
      error: rpcMessage(error.message, {
        forbidden: "You do not have permission to arrange team members.",
        "team member not found": "That team member no longer exists.",
        "invalid direction": "Choose whether to move the team member up or down.",
      }, "The team member placement could not be changed."),
    };
  }
  revalidatePath("/admin/team");
  revalidatePath("/team");
  return { message: `Team member moved ${parsed.data.direction}.` };
}
