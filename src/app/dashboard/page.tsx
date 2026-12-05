import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";
import { buttonClass } from "@/components/ui/button";
import { getWhatsAppGroupUrl } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Overview" };

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: student }, { data: receiptSubmission, error: submissionError }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("students").select("verification_status, matric_no, verification_reason").eq("user_id", user.id).maybeSingle(),
    supabase.from("manual_payment_submissions")
      .select("id")
      .eq("student_id", user.id)
      .in("status", ["submitted", "confirmed"])
      .limit(1)
      .maybeSingle(),
  ]);
  if (submissionError) throw new Error("Your fee receipt status could not be loaded.");

  const status = (student?.verification_status ?? "registered") as VerificationStatus;
  let whatsappGroupLink: string | null = null;
  if (receiptSubmission) {
    const { data, error } = await supabase.rpc("student_whatsapp_group_link");
    if (error) throw new Error("The student WhatsApp group link could not be loaded.");
    whatsappGroupLink = getWhatsAppGroupUrl(data);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Hello, {profile?.full_name?.split(" ")[0] ?? "student"}</h1>
        <p className="mt-1 text-muted">Your account and verification status.</p>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Student verification</h2>
          <StatusBadge status={status} />
        </div>
        {status === "registered" && (
          <p className="text-muted">
            Your account is not yet a verified student record. Submit your matriculation number to start.
          </p>
        )}
        {status === "pending_verification" && (
          <p className="text-muted">
            Matriculation number {student?.matric_no}. Staff are reviewing it. You will see the result here.
          </p>
        )}
        {status === "verified" && (
          <p className="text-muted">You are verified. Subject registration opens in the next release.</p>
        )}
        {status === "rejected" && (
          <p className="text-muted">
            Your submission was rejected{student?.verification_reason ? `: ${student.verification_reason}` : "."} Fix the
            details and submit again.
          </p>
        )}
        {(status === "registered" || status === "rejected") && (
          <Link href="/dashboard/verification" className={buttonClass("primary")}>
            Submit matriculation number
          </Link>
        )}
      </Card>

      {receiptSubmission ? (
        <Card className="space-y-2 border-success/30">
          <h2 className="text-lg font-semibold">Student WhatsApp group</h2>
          {whatsappGroupLink ? (
            <>
              <p className="text-sm text-muted">Your fee receipt has been submitted. Join the student group for updates.</p>
              <a
                href={whatsappGroupLink}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass("primary")}
              >
                Join WhatsApp group
              </a>
            </>
          ) : (
            <p className="text-sm text-muted">Your fee receipt is on file. The group invite is not available yet; contact an administrator.</p>
          )}
        </Card>
      ) : null}
    </div>
  );
}
