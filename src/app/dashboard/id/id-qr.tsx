"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FeedbackAlert } from "@/components/ui/alert";
import { useActionFeedback } from "@/components/ui/toast";
import { ConfirmedForm } from "@/components/confirmed-form";
import { generateIdQr } from "./actions";

export function IdQr() {
  const [state, action, pending] = useActionState(generateIdQr, undefined);
  useActionFeedback(state, { error: "QR code could not be generated" });
  return (
    <ConfirmedForm
      action={action}
      className="space-y-3"
      confirmation={{
        title: "Generate a new QR code?",
        description: "Generating a new code will immediately cancel your currently displayed QR code.",
        confirmLabel: "Generate new code",
      }}
      skipConfirmation={() => !state?.qr}
    >
      {state?.qr ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={state.qr} alt="QR code for staff to scan to verify your student status" width={240} height={240} className="rounded-control border border-border bg-white p-2" />
      ) : null}
      {state?.minutes ? <p className="text-sm text-muted">Valid for {state.minutes} minutes. Generating a new code cancels this one.</p> : null}
      {state?.error ? <FeedbackAlert>{state.error}</FeedbackAlert> : null}
      <Button type="submit" disabled={pending}>{pending ? "Generating..." : state?.qr ? "Generate a new QR code" : "Show my QR code"}</Button>
    </ConfirmedForm>
  );
}
