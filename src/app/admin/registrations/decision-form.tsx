"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FeedbackAlert } from "@/components/ui/alert";
import { useActionFeedback } from "@/components/ui/toast";
import { ConfirmedForm } from "@/components/confirmed-form";
import { decideRegistration } from "./actions";

export function DecisionForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(decideRegistration, undefined);
  useActionFeedback(state, {
    error: "Registration decision could not be saved",
    success: "Registration decision saved",
  });
  const [rejecting, setRejecting] = useState(false);
  const confirmation = rejecting
    ? {
        title: "Confirm registration rejection",
        description: "Reject this subject registration? The student will need to register again if the registration window allows it.",
        confirmLabel: "Reject registration",
      }
    : {
        title: "Confirm registration approval",
        description: "Approve this subject registration and grant the student access to the subject?",
        confirmLabel: "Approve registration",
      };

  return (
    <ConfirmedForm action={action} confirmation={confirmation} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {rejecting ? (
        <div className="space-y-1.5">
          <label htmlFor={`reason-${id}`} className="block text-sm font-semibold">Reason for rejection</label>
          <textarea id={`reason-${id}`} name="reason" rows={2} maxLength={500} required
            className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {rejecting ? (
          <>
            <Button type="submit" name="decision" value="reject" variant="danger" disabled={pending}>Confirm rejection</Button>
            <Button type="button" variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button>
          </>
        ) : (
          <>
            <Button type="submit" name="decision" value="approve" disabled={pending}>Approve</Button>
            <Button type="button" variant="secondary" onClick={() => setRejecting(true)}>Reject</Button>
          </>
        )}
      </div>
      {state?.error ? <FeedbackAlert>{state.error}</FeedbackAlert> : null}
    </ConfirmedForm>
  );
}
