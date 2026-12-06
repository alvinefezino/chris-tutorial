"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { FeedbackAlert } from "@/components/ui/alert";
import { useActionFeedback } from "@/components/ui/toast";
import { ConfirmedForm } from "@/components/confirmed-form";
import { reviewVerification } from "./actions";

export function ReviewRow({ studentId }: { studentId: string }) {
  const [state, action, pending] = useActionState(reviewVerification, undefined);
  useActionFeedback(state, {
    error: "Student verification could not be reviewed",
    success: "Student verification updated",
  });
  const [rejecting, setRejecting] = useState(false);
  const confirmation = rejecting
    ? {
        title: "Confirm student rejection",
        description: "Reject this verification request? The student will need to correct their details and submit again.",
        confirmLabel: "Reject verification",
      }
    : {
        title: "Confirm student verification",
        description: "Verify this student's identity and allow them to use verified-student features?",
        confirmLabel: "Verify student",
      };

  return (
    <ConfirmedForm action={action} confirmation={confirmation} className="space-y-3">
      <input type="hidden" name="student" value={studentId} />
      {rejecting ? (
        <div className="space-y-1.5">
          <label htmlFor={`reason-${studentId}`} className="block text-sm font-semibold">
            Reason for rejection
          </label>
          <textarea
            id={`reason-${studentId}`}
            name="reason"
            rows={2}
            maxLength={500}
            required
            className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base"
          />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {rejecting ? (
          <>
            <Button type="submit" name="decision" value="reject" variant="danger" disabled={pending}>
              Confirm rejection
            </Button>
            <Button type="button" variant="secondary" onClick={() => setRejecting(false)}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button type="submit" name="decision" value="approve" disabled={pending}>
              Approve
            </Button>
            <Button type="button" variant="secondary" onClick={() => setRejecting(true)}>
              Reject
            </Button>
          </>
        )}
      </div>
      {state?.error ? <FeedbackAlert>{state.error}</FeedbackAlert> : null}
    </ConfirmedForm>
  );
}
