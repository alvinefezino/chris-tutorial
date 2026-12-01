"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/app/(auth)/actions";

type Props = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  className?: string;
  encType?: "application/x-www-form-urlencoded" | "multipart/form-data" | "text/plain";
  children?: React.ReactNode;
};

/** Form wrapper with consistent pending, error and success states. */
export function ActionForm({ action, submitLabel, pendingLabel, variant = "primary", className, encType, children }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} encType={encType} className={cn("space-y-3", className)}>
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? (pendingLabel ?? "Saving...") : submitLabel}
      </Button>
      {state?.error ? (
        <p role="alert" className="text-sm font-semibold text-danger">
          {state.error}
        </p>
      ) : null}
      {state?.message ? (
        <p role="status" className="text-sm font-semibold text-success">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
