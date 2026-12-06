import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getBankTransferDetails } from "@/lib/bank-transfer";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { buttonClass } from "@/components/ui/button";
import { formatNaira } from "@/lib/money";
import { formatLagos } from "@/lib/dates";
import { nowIso } from "@/lib/time";
import { one } from "@/lib/utils";
import { requestRefund } from "./actions";

export const metadata: Metadata = { title: "Finance Centre" };

const payLabel = { pending: "Awaiting confirmation", succeeded: "Paid", failed: "Failed", abandoned: "Not completed" } as const;
const refundLabel = { requested: "Refund requested", approved: "Refund approved", rejected: "Refund rejected", processing: "Refund processing", processed: "Refunded", failed: "Refund needs staff follow-up" } as const;

type Pay = {
  id: string; reference: string; status: keyof typeof payLabel; payment_method: string; amount_kobo: number; package_name: string; paid_at: string | null; created_at: string;
  receipts: { id: string; receipt_no: string } | { id: string; receipt_no: string }[] | null;
  refund_requests: { status: keyof typeof refundLabel }[] | null;
  manual_payment_submissions: { status: string }[] | null;
};

async function settingNumber(supabase: Awaited<ReturnType<typeof createClient>>, key: string, fallback: number) {
  const { data } = await supabase.from("settings").select("value").eq("key", key).maybeSingle();
  return Number(data?.value ?? fallback);
}

export default async function FinancePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const now = nowIso();
  const [{ data: st }, { data: regs }, { data: subs }, { data: packages }, { data: payments }, warnDays, refundDays] = await Promise.all([
    supabase.from("students").select("verification_status").eq("user_id", user.id).maybeSingle(),
    supabase.from("subject_registrations").select("subject_id, subjects(name)").eq("student_id", user.id).eq("status", "approved"),
    supabase.from("subscriptions").select("subject_id, ends_at").eq("student_id", user.id),
    supabase.from("packages").select("id, name, description, price_kobo, pricing, discount_percent, duration_days, package_subjects(subjects(name))").eq("is_available", true).order("price_kobo"),
    supabase
      .from("payments")
      .select("id, reference, status, payment_method, amount_kobo, package_name, paid_at, created_at, receipts(id, receipt_no), refund_requests(status), manual_payment_submissions(status)")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    settingNumber(supabase, "billing.expiry_warning_days", 7),
    settingNumber(supabase, "refund.window_days", 7),
  ]);
  const bankDetails = await getBankTransferDetails(supabase);

  const nowMs = new Date(now).getTime();
  const endBySubject = new Map<string, number>();
  for (const s of subs ?? []) endBySubject.set(s.subject_id, Math.max(endBySubject.get(s.subject_id) ?? 0, new Date(s.ends_at).getTime()));

  const verified = st?.verification_status === "verified";
  const rows = (regs ?? []).map((r) => {
    const end = endBySubject.get(r.subject_id);
    const state: "none" | "expired" | "expiring" | "active" = !end ? "none" : end <= nowMs ? "expired" : end - nowMs <= warnDays * 86400000 ? "expiring" : "active";
    return { id: r.subject_id, name: one(r.subjects as { name: string } | { name: string }[] | null)?.name ?? "Subject", end, state };
  });
  const stateText = { none: "Not subscribed", expired: "Expired", expiring: "Expiring soon", active: "Active" } as const;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Finance Centre</h1>
        <p className="mt-1 text-muted">Your subscriptions, payments and receipts. Records and results stay available when a subscription expires.</p>
      </div>

      {!verified ? (
        <Card>
          <p className="font-semibold">Verify your student record to subscribe.</p>
          <Link href="/dashboard/verification" className={buttonClass("primary", "md", "mt-4")}>Go to verification</Link>
        </Card>
      ) : null}

      <section className="space-y-3" aria-labelledby="subs">
        <h2 id="subs" className="text-lg font-semibold">Your subjects</h2>
        {rows.length === 0 ? (
          <Card><p className="text-muted">Register for subjects first. Approved registrations appear here.</p></Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {rows.map((r) => (
              <li key={r.id}>
                <Card className="space-y-1">
                  <p className="font-semibold">{r.name}</p>
                  <p className={r.state === "active" ? "text-sm font-semibold text-success" : r.state === "expiring" ? "text-sm font-semibold text-warning" : "text-sm font-semibold text-danger"}>
                    {stateText[r.state]}
                  </p>
                  <p className="text-sm text-muted">
                    {r.end ? `${r.state === "expired" ? "Ended" : "Until"} ${formatLagos(new Date(r.end).toISOString())}` : "Sessions and exams need a subscription."}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="pk">
        <h2 id="pk" className="text-lg font-semibold">Packages</h2>
        {!bankDetails.configured ? <p className="text-sm text-warning">Bank transfer details are not set up yet, so checkout is temporarily unavailable.</p> : null}
        {(packages ?? []).length === 0 ? (
          <Card><p className="text-muted">No packages are available yet. The administrators set them up.</p></Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {(packages ?? []).map((p) => {
              const names = ((p.package_subjects ?? []) as { subjects: { name: string } | { name: string }[] | null }[]).map((x) => one(x.subjects)?.name).filter(Boolean);
              return (
                <li key={p.id}>
                  <Card className="flex h-full flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-semibold">{p.name}</p>
                      {p.description ? <p className="text-sm text-muted">{p.description}</p> : null}
                      <p className="text-sm text-muted">{names.join(", ")}</p>
                      <p className="text-lg font-bold">
                        {formatNaira(p.price_kobo)}
                        {p.pricing === "per_subject" ? " per subject" : ""}
                        <span className="text-sm font-normal text-muted"> for {p.duration_days} days</span>
                      </p>
                      {p.discount_percent > 0 ? <p className="text-sm font-semibold text-success">{p.discount_percent}% discount applied at checkout</p> : null}
                    </div>
                    {verified && bankDetails.configured ? <Link href={`/dashboard/finance/checkout/${p.id}`} className={buttonClass("primary")}>Choose package</Link> : null}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="hist">
        <h2 id="hist" className="text-lg font-semibold">Payment history</h2>
        {(payments ?? []).length === 0 ? (
          <Card><p className="text-muted">No payments yet.</p></Card>
        ) : (
          <ul className="space-y-3">
            {((payments ?? []) as unknown as Pay[]).map((p) => {
              const receipt = one(p.receipts);
              const refund = p.refund_requests?.[0];
              const transferStatus = p.manual_payment_submissions?.[0]?.status;
              const paymentStatus = p.status === "pending" && p.payment_method === "bank_transfer"
                ? transferStatus === "submitted" ? "Transfer awaiting review"
                  : transferStatus === "rejected" ? "Transfer report rejected"
                    : "Awaiting bank transfer"
                : p.status === "pending" ? "Legacy payment needs staff review" : payLabel[p.status];
              const refundable = p.status === "succeeded" && !refund && p.paid_at && nowMs - new Date(p.paid_at).getTime() <= refundDays * 86400000;
              return (
                <li key={p.id}>
                  <Card className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{p.package_name}</p>
                        <p className="text-sm text-muted break-all">{p.reference}</p>
                        <p className="text-sm text-muted">{formatLagos(p.paid_at ?? p.created_at)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">{formatNaira(p.amount_kobo)}</p>
                        <p className={p.status === "succeeded" ? "text-sm font-semibold text-success" : p.status === "failed" ? "text-sm font-semibold text-danger" : "text-sm font-semibold text-warning"}>
                          {paymentStatus}
                        </p>
                        {refund ? <p className="text-sm font-semibold">{refundLabel[refund.status]}</p> : null}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {receipt ? (
                        <a href={`/dashboard/finance/receipts/${receipt.id}`} className={buttonClass("secondary")}>Download receipt {receipt.receipt_no}</a>
                      ) : null}
                      {p.status === "pending" && p.payment_method === "bank_transfer" ? (
                        <Link href={`/dashboard/finance/transfer/${p.id}`} className={buttonClass("secondary")}>
                          {transferStatus === "submitted" ? "View transfer report" : "Continue bank transfer"}
                        </Link>
                      ) : null}
                    </div>
                    {refundable ? (
                      <details>
                        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-accent">Request a refund</summary>
                        <ActionForm
                          action={requestRefund}
                          submitLabel="Send refund request"
                          variant="secondary"
                          className="mt-3"
                          confirmation={{
                            title: "Send refund request?",
                            description: "Submit this request for staff review? You cannot send another refund request for the same payment while this request is being reviewed.",
                            confirmLabel: "Send refund request",
                          }}
                        >
                          <input type="hidden" name="payment" value={p.id} />
                          <Field label="Reason" id={`why-${p.id}`} name="reason" required />
                        </ActionForm>
                      </details>
                    ) : null}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
