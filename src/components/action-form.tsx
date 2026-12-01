"use client";

import { useActionState, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FeedbackAlert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { useActionFeedback } from "@/components/ui/toast";
import type { ActionState } from "@/app/(auth)/actions";

type Props = {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  className?: string;
  encType?: "application/x-www-form-urlencoded" | "multipart/form-data" | "text/plain";
  children?: React.ReactNode;
  confirmation?: { title: string; description: string; confirmLabel?: string };
};

/** Form wrapper with consistent pending, error, success, and destructive-action confirmation states. */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  variant = "primary",
  className,
  encType,
  children,
  confirmation,
}: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  useActionFeedback(state);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedSubmission = useRef(false);
  const confirmationDetails = confirmation ?? (variant === "danger"
    ? {
        title: `Confirm ${submitLabel.toLowerCase()}`,
        description: `Continue with ${submitLabel.toLowerCase()}? This action may be difficult to undo.`,
        confirmLabel: submitLabel,
      }
    : undefined);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!confirmationDetails) return;
    if (confirmedSubmission.current) {
      confirmedSubmission.current = false;
      return;
    }
    event.preventDefault();
    setConfirmOpen(true);
  }

  function confirmSubmission() {
    confirmedSubmission.current = true;
    setConfirmOpen(false);
    formRef.current?.requestSubmit();
  }

  return (
    <>
      <form ref={formRef} action={formAction} encType={encType} className={cn("min-w-0 space-y-3", className)} onSubmit={handleSubmit}>
        {children}
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? (pendingLabel ?? "Saving...") : submitLabel}
        </Button>
        {state?.error ? <FeedbackAlert>{state.error}</FeedbackAlert> : null}
      </form>
      {confirmationDetails ? (
        <ConfirmDialog
          open={confirmOpen}
          title={confirmationDetails.title}
          description={confirmationDetails.description}
          confirmLabel={confirmationDetails.confirmLabel ?? submitLabel}
          onConfirm={confirmSubmission}
          onCancel={() => setConfirmOpen(false)}
        />
      ) : null}
    </>
  );
}
