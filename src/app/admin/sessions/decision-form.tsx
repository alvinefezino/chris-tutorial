"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FeedbackAlert } from "@/components/ui/alert";
import { useActionFeedback } from "@/components/ui/toast";
import { ConfirmedForm } from "@/components/confirmed-form";
import { decideSession } from "./actions";

export function SessionDecision({ id, mode, venue, url }: { id: string; mode: "physical" | "online"; venue: string | null; url: string | null }) {
  const [state, action, pending] = useActionState(decideSession, undefined);
  useActionFeedback(state, {
    error: "Session decision could not be saved",
    success: "Session decision saved",
  });
  const [rejecting, setRejecting] = useState(false);
  const confirmation = rejecting
    ? {
        title: "Confirm session rejection",
        description: "Reject this tutor's session proposal? The session will not be available for students to book.",
        confirmLabel: "Reject session",
      }
    : {
        title: "Confirm session approval",
        description: "Approve this session and make it available to eligible students?",
        confirmLabel: "Approve session",
      };

  return (
    <ConfirmedForm action={action} confirmation={confirmation} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      {rejecting ? (
        <div className="space-y-1.5">
          <label htmlFor={`r-${id}`} className="block text-sm font-semibold">Reason for rejection</label>
          <textarea id={`r-${id}`} name="reason" rows={2} maxLength={500} required className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
        </div>
      ) : mode === "physical" ? (
        <Field label="Venue" id={`v-${id}`} name="venue" defaultValue={venue ?? ""} hint="Required to approve a physical session." />
      ) : (
        <Field label="Meeting link" id={`u-${id}`} name="url" type="url" defaultValue={url ?? ""} hint="Required to approve an online session." />
      )}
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
