import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";
import { VerificationForm } from "../verification-form";

export const metadata: Metadata = { title: "Verification" };

export default async function VerificationPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: student } = await supabase
    .from("students")
    .select("verification_status, verification_reason, matric_no, level, is_carryover, department, programme")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!student) redirect("/dashboard");

  const status = student.verification_status as VerificationStatus;
  const canSubmit = status === "registered" || status === "rejected";

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Verification</h1>
        <StatusBadge status={status} />
      </div>
      <Card className="space-y-4">
        {status === "rejected" && student.verification_reason ? (
          <p role="alert" className="rounded-control bg-danger-bg px-3 py-2 text-sm font-semibold text-danger">
            Reason: {student.verification_reason}
          </p>
        ) : null}
        {canSubmit ? (
          <VerificationForm
            level={student.level}
            isCarryover={student.is_carryover}
            department={student.department}
            programme={student.programme}
          />
        ) : (
          <p className="text-muted">
            {status === "verified"
              ? "Your matriculation number is verified."
              : `Matriculation number ${student.matric_no} is waiting for staff review.`}
          </p>
        )}
      </Card>
    </div>
  );
}
