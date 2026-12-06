import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getBankTransferDetails } from "@/lib/bank-transfer";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { buttonClass } from "@/components/ui/button";
import { formatNaira } from "@/lib/money";
import { formatLagos } from "@/lib/dates";
import { submitManualPayment } from "../../actions";

export const metadata: Metadata = { title: "Bank transfer" };

type Submission = {
  id: string;
  status: string;
  transfer_reference: string;
  review_note: string | null;
  submitted_at: string;
};

export default async function BankTransferPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: payment, error } = await supabase
    .from("payments")
    .select("id, reference, amount_kobo, package_name, status, payment_method, manual_payment_submissions(id, status, transfer_reference, review_note, submitted_at)")
    .eq("id", id)
    .eq("student_id", user.id)
    .maybeSingle();
  if (error) throw new Error("Could not load this bank transfer.");
  if (!payment || payment.payment_method !== "bank_transfer") notFound();

  const details = await getBankTransferDetails(supabase);
  const submissions = (payment.manual_payment_submissions ?? []) as Submission[];
  const latest = [...submissions].sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))[0];
  const canSubmit = payment.status === "pending" && latest?.status !== "submitted" && latest?.status !== "confirmed";

  return (
    <div className="max-w-xl space-y-6">
      <Link href="/dashboard/finance" className="text-sm font-semibold text-accent underline underline-offset-4">Back to Finance Centre</Link>
      <div>
        <h1 className="text-2xl font-bold">Bank transfer</h1>
        <p className="mt-1 text-muted">{payment.package_name} · {formatNaira(payment.amount_kobo)}</p>
        <p className="mt-1 break-all text-sm text-muted">Payment reference: {payment.reference}</p>
      </div>

      {payment.status === "succeeded" ? (
        <Card role="status"><p className="font-semibold text-success">Payment confirmed. Your subscription is active.</p></Card>
      ) : payment.status !== "pending" ? (
        <Card role="alert"><p className="font-semibold">This payment is {payment.status} and cannot accept a transfer report.</p></Card>
      ) : latest?.status === "submitted" ? (
        <Card role="status" className="space-y-2">
          <p className="font-semibold">Transfer submitted for review</p>
          <p className="text-sm text-muted">Reference: {latest.transfer_reference}</p>
          <p className="text-sm text-muted">Submitted: {formatLagos(latest.submitted_at)}</p>
          <p className="text-sm text-muted">Staff will verify your receipt before activating the subscription.</p>
        </Card>
      ) : (
        <>
          {latest?.status === "rejected" ? (
            <Card role="alert" className="space-y-1">
              <p className="font-semibold text-danger">The previous transfer report was rejected.</p>
              {latest.review_note ? <p className="text-sm text-muted">{latest.review_note}</p> : null}
              <p className="text-sm text-muted">If you have made a valid transfer, submit its reference and receipt image again.</p>
            </Card>
          ) : null}

          {details.configured ? (
            <Card className="space-y-3">
              <h2 className="text-lg font-semibold">Transfer to this account</h2>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div><dt className="text-sm text-muted">Bank</dt><dd className="font-semibold">{details.bankName}</dd></div>
                <div><dt className="text-sm text-muted">Account name</dt><dd className="font-semibold">{details.accountName}</dd></div>
                <div><dt className="text-sm text-muted">Account number</dt><dd className="font-semibold">{details.accountNumber}</dd></div>
                <div><dt className="text-sm text-muted">Amount</dt><dd className="font-semibold">{formatNaira(payment.amount_kobo)}</dd></div>
              </dl>
            </Card>
          ) : (
            <Card role="alert"><p className="font-semibold text-danger">Bank transfer details are not currently available. Contact an administrator before transferring.</p></Card>
          )}

          {canSubmit && details.configured ? (
            <Card>
              <ActionForm
                action={submitManualPayment}
                submitLabel="Submit transfer for review"
                pendingLabel="Submitting..."
                encType="multipart/form-data"
                confirmation={{
                  title: "Submit transfer details?",
                  description: "Submit this bank reference and receipt for staff review? You will not be able to edit this report while it is under review.",
                  confirmLabel: "Submit transfer",
                }}
              >
                <input type="hidden" name="payment" value={payment.id} />
                <Field label="Bank transfer reference" id="transfer_reference" required maxLength={120} />
                <div className="space-y-1.5">
                  <label htmlFor="proof" className="block text-sm font-semibold">Transfer receipt image</label>
                  <input
                    id="proof"
                    name="proof"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    className="min-h-11 w-full rounded-control border border-border bg-surface px-3 py-2 text-base"
                    aria-describedby="proof-hint"
                  />
                  <p id="proof-hint" className="text-sm text-muted">JPEG, PNG, or WebP; maximum 5 MB. Do not upload images containing unrelated sensitive information.</p>
                </div>
              </ActionForm>
            </Card>
          ) : null}
        </>
      )}

      <Link href="/dashboard/finance" className={buttonClass("secondary")}>Return to Finance Centre</Link>
    </div>
  );
}
