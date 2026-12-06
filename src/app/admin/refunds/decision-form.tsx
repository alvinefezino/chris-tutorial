"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FeedbackAlert } from "@/components/ui/alert";
import { useActionFeedback } from "@/components/ui/toast";
import { ConfirmedForm } from "@/components/confirmed-form";
import { decideRefund } from "./actions";

export function RefundDecision({ id }: { id: string }) {
  const [state, action, pending] = useActionState(decideRefund, undefined);
  useActionFeedback(state, {
    error: "Refund decision could not be saved",
    success: "Refund decision saved",
  });
  const [rejecting, setRejecting] = useState(false);
  const confirmation = rejecting
    ? {
        title: "Confirm refund rejection",
        description: "Reject this refund request? This decision will be recorded for the student.",
        confirmLabel: "Reject refund",
      }
    : {
        title: "Confirm refund approval",
        description: "Approve this refund request so staff can record the completed refund?",
        confirmLabel: "Approve refund",
      };

  return (
    <ConfirmedForm action={action} confirmation={confirmation} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {rejecting ? (
        <div className="space-y-1.5">
          <label htmlFor={`n-${id}`} className="block text-sm font-semibold">Reason for rejection</label>
          <textarea id={`n-${id}`} name="note" rows={2} maxLength={500} required className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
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
            <Button type="submit" name="decision" value="approve" disabled={pending}>{pending ? "Working..." : "Approve refund"}</Button>
            <Button type="button" variant="secondary" onClick={() => setRejecting(true)}>Reject</Button>
          </>
        )}
      </div>
      {state?.error ? <FeedbackAlert>{state.error}</FeedbackAlert> : null}
    </ConfirmedForm>
  );
}
