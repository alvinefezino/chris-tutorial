import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/utils";
import { getDefaultPostLoginDestination } from "@/lib/roles";

export const getUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const getRoles = cache(async (): Promise<string[]> => {
  const user = await getUser();
  if (!user) return [];
  const supabase = await createClient();
  const { data } = await supabase.from("user_roles").select("roles(key)").eq("user_id", user.id);
  return (data ?? []).flatMap((row) => {
    const role = row.roles as unknown as { key: string } | { key: string }[] | null;
    return Array.isArray(role) ? role.map((r) => r.key) : role ? [role.key] : [];
  });
});

export const hasPermission = cache(async (permission: string): Promise<boolean> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("has_permission", { p: permission });
  return data === true;
});

export async function getPostLoginDestination(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  next?: string | null,
): Promise<{ destination: string } | { error: string }> {
  const requestedDestination = safeNext(next, "");
  if (requestedDestination) return { destination: requestedDestination };

  const { data, error } = await supabase
    .from("user_roles")
    .select("roles(key)")
    .eq("user_id", userId);

  if (error) {
    console.error("Could not load account roles after sign-in:", error.message);
    return { error: "Your account access could not be loaded. Please try again or contact an administrator." };
  }

  const roles = (data ?? []).flatMap((row) => {
    const role = row.roles as unknown as { key: string } | { key: string }[] | null;
    return Array.isArray(role) ? role.map((item) => item.key) : role ? [role.key] : [];
  });

  return { destination: getDefaultPostLoginDestination(roles) };
}

export async function requirePermission(permission: string) {
  await requireUser();
  if (!(await hasPermission(permission))) redirect("/dashboard");
}

export function isStaff(roles: string[]) {
  return roles.some((r) => r !== "student");
}
