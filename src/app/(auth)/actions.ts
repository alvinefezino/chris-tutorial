"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/utils";
import { getPostLoginDestination } from "@/lib/auth";
import { getSignupErrorMessage } from "@/lib/signup-error";

export type ActionState = { error?: string; message?: string } | undefined;

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name."),
  email: z.email("Enter a valid email address."),
  password: z.string().min(10, "Use at least 10 characters for your password."),
});

const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function register(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.fullName } },
  });
  if (error) {
    console.error("Supabase sign-up failed", {
      code: error.code ?? "unknown",
      status: error.status ?? null,
    });
    return { error: getSignupErrorMessage(error.code) };
  }
  if (!data.session) {
    return { error: "Email confirmation is still enabled for this Supabase project. Ask an administrator to turn it off, then try again." };
  }
  redirect("/dashboard");
}

export async function login(_: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "Email or password is incorrect." };

  const result = await getPostLoginDestination(supabase, data.user.id, String(formData.get("next") ?? ""));
  if ("error" in result) return { error: result.error };
  redirect(result.destination);
}

export async function signInWithGoogle(formData: FormData) {
  const next = safeNext(String(formData.get("next") ?? ""), "");
  const callbackUrl = new URL("/auth/callback", env.NEXT_PUBLIC_SITE_URL);
  if (next) callbackUrl.searchParams.set("next", next);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl.toString() },
  });
  if (error || !data.url) redirect("/login?error=oauth");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
