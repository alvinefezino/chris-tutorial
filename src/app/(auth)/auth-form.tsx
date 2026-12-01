"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import type { ActionState } from "./actions";

type Props = {
  mode: "login" | "register";
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  next?: string;
};

export function AuthForm({ mode, action, next }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const register = mode === "register";

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state?.error ? (
        <p role="alert" className="rounded-control bg-danger-bg px-3 py-2 text-sm font-semibold text-danger">
          {state.error}
        </p>
      ) : null}
      {state?.message ? (
        <p role="status" className="rounded-control bg-success-bg px-3 py-2 text-sm font-semibold text-success">
          {state.message}
        </p>
      ) : null}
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
