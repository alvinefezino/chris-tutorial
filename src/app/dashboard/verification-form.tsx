"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FeedbackAlert } from "@/components/ui/alert";
import { useActionFeedback } from "@/components/ui/toast";
import { ConfirmedForm } from "@/components/confirmed-form";
import { submitVerification } from "./actions";

export function VerificationForm({
  level,
  isCarryover,
  department,
  programme,
}: {
  level: number | null;
  isCarryover: boolean;
  department: string | null;
  programme: string | null;
}) {
  const [state, action, pending] = useActionState(submitVerification, undefined);
  useActionFeedback(state, {
    error: "Verification could not be submitted",
    success: "Verification submitted",
  });
  return (
    <ConfirmedForm
      action={action}
      className="space-y-4"
      noValidate
      confirmation={{
        title: "Submit your student verification?",
        description: "Submit these academic and matriculation details for staff review? You cannot edit your academic details while verification is pending.",
        confirmLabel: "Submit for verification",
      }}
    >
      {state?.error ? <FeedbackAlert>{state.error}</FeedbackAlert> : null}
      <div className="space-y-1.5">
        <label htmlFor="level" className="block text-sm font-semibold">Level</label>
        <select id="level" name="level" required defaultValue={level?.toString() ?? "100"} className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
          {[100, 200, 300, 400, 500, 600].map((value) => <option key={value} value={value}>{value}-level student</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="student_type" className="block text-sm font-semibold">Student type</label>
        <select id="student_type" name="student_type" defaultValue={isCarryover ? "carryover" : "regular"} className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
          <option value="regular">Regular student</option>
          <option value="carryover">Carryover student</option>
        </select>
      </div>
      <Field label="Department" id="department" autoComplete="off" defaultValue={department ?? ""} required />
      <Field label="Programme" id="programme" autoComplete="off" defaultValue={programme ?? ""} required />
      <Field
        label="Matriculation/JAMB Reg No."
        id="matric"
        autoComplete="off"
        hint="Enter your matriculation or JAMB registration number."
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? "Submitting..." : "Submit for verification"}
      </Button>
    </ConfirmedForm>
  );
}
