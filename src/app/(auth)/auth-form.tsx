"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FeedbackAlert } from "@/components/ui/alert";
import { useActionFeedback } from "@/components/ui/toast";
import type { ActionState } from "./actions";

type Props = {
  mode: "login" | "register";
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  next?: string;
};

export function AuthForm({ mode, action, next }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const register = mode === "register";
  useActionFeedback(state, {
    error: register ? "Account could not be created" : "Sign-in failed",
    success: register ? "Account created" : "Sign-in complete",
  });

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state?.error ? <FeedbackAlert>{state.error}</FeedbackAlert> : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {register ? <Field label="Full name" id="fullName" autoComplete="name" required /> : null}
      <Field label="Email" id="email" type="email" autoComplete="email" required />
      <Field
        label="Password"
        id="password"
        type="password"
        autoComplete={register ? "new-password" : "current-password"}
        hint={register ? "At least 10 characters." : undefined}
        required
      />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? (register ? "Creating account..." : "Signing in...") : register ? "Create account" : "Sign in"}
      </Button>
    </form>
  );
}
