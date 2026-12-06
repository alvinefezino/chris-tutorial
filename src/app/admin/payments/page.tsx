import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/button";
import { formatNaira } from "@/lib/money";
import { formatLagos } from "@/lib/dates";
import { one } from "@/lib/utils";
import { confirmManualPayment, markStalePayments, rejectManualPayment } from "./actions";

export const metadata: Metadata = { title: "Payments" };

const STATUSES = ["pending", "succeeded", "failed", "abandoned"] as const;
const PAGE = 25;

type Row = {
  id: string; reference: string; status: string; amount_kobo: number; package_name: string; created_at: string;
  students: { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null } | { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null }[] | null;
};

type TransferRow = {
  id: string;
  transfer_reference: string;
  proof_path: string;
  submitted_at: string;
  payments: {
    package_name: string;
    amount_kobo: number;
    students: { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null } | { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null }[] | null;
  } | {
    package_name: string;
    amount_kobo: number;
    students: { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null } | { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null }[] | null;
  }[] | null;
};

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  await requirePermission("billing.manage");
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status);
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let q = supabase
    .from("payments")
    .select("id, reference, status, amount_kobo, package_name, created_at, students(matric_no, profiles(full_name))", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status) q = q.eq("status", status);
  const [{ data, count }, { data: paid }, { data: transferData, error: transferError }] = await Promise.all([
    q,
    supabase.from("payments").select("amount_kobo").eq("status", "succeeded").limit(10000),
    supabase
      .from("manual_payment_submissions")
      .select("id, transfer_reference, proof_path, submitted_at, payments!inner(package_name, amount_kobo, students(matric_no, profiles(full_name)))")
      .eq("status", "submitted")
      .order("submitted_at", { ascending: true }),
  ]);
  if (transferError) throw new Error("Could not load bank transfer submissions.");
  const rows = (data ?? []) as unknown as Row[];
  const transfers = (transferData ?? []) as unknown as TransferRow[];
  const transfersWithProof = await Promise.all(transfers.map(async (transfer) => {
    const { data: signed, error } = await supabase.storage.from("payment-proofs").createSignedUrl(transfer.proof_path, 60 * 10);
    if (error || !signed) throw new Error("Could not create a temporary link for a transfer receipt.");
    return { ...transfer, proofUrl: signed.signedUrl };
  }));
  const total = (paid ?? []).reduce((n, p) => n + p.amount_kobo, 0);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (p: number) => `/admin/payments?${new URLSearchParams({ ...(status && { status }), page: String(p) })}`;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Payments</h1>

      <div className="grid gap-3 sm:grid-cols-2">
        <Card><p className="text-sm text-muted">Confirmed revenue (all time)</p><p className="text-2xl font-bold">{formatNaira(total)}</p></Card>
        <Card className="space-y-2">
          <p className="text-sm text-muted">Pending transfers</p>
          <ActionForm
            action={markStalePayments}
            submitLabel="Mark 24-hour-old transfers not completed"
            variant="secondary"
            pendingLabel="Updating..."
            confirmation={{
              title: "Update old pending transfers?",
              description: "Mark all bank transfers pending for more than 24 hours as not completed? Affected students may need to start a new transfer.",
              confirmLabel: "Update transfers",
            }}
          >
            <p className="text-sm text-muted">Only pending bank transfers older than 24 hours are affected.</p>
          </ActionForm>
        </Card>
      </div>

      <section className="space-y-3" aria-labelledby="transfer-review">
        <h2 id="transfer-review" className="text-lg font-semibold">Bank transfer submissions</h2>
        {transfersWithProof.length === 0 ? (
          <Card><p className="text-muted">No transfer submissions are waiting for review.</p></Card>
        ) : (
          <ul className="space-y-3">
            {transfersWithProof.map((transfer) => {
              const payment = one(transfer.payments);
              const student = one(payment?.students ?? null);
              return (
                <li key={transfer.id}>
                  <Card className="space-y-4">
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div><dt className="text-sm text-muted">Student</dt><dd className="font-semibold">{one(student?.profiles ?? null)?.full_name ?? "Student"} <span className="font-normal text-muted">{student?.matric_no}</span></dd></div>
                      <div><dt className="text-sm text-muted">Package</dt><dd className="font-semibold">{payment?.package_name}, {formatNaira(payment?.amount_kobo ?? 0)}</dd></div>
                      <div><dt className="text-sm text-muted">Transfer reference</dt><dd className="break-all font-semibold">{transfer.transfer_reference}</dd></div>
                      <div><dt className="text-sm text-muted">Submitted</dt><dd>{formatLagos(transfer.submitted_at)}</dd></div>
                    </dl>
                    <a href={transfer.proofUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>View receipt image (10-minute link)</a>
                    <div className="flex flex-wrap items-end gap-3">
                      <ActionForm
                        action={confirmManualPayment}
                        submitLabel="Confirm transfer"
                        pendingLabel="Confirming..."
                        confirmation={{
                          title: "Confirm this transfer?",
                          description: `Confirm the ${formatNaira(payment?.amount_kobo ?? 0)} transfer from ${one(student?.profiles ?? null)?.full_name ?? "this student"} and activate their subscription?`,
                          confirmLabel: "Confirm transfer",
                        }}
                      >
                        <input type="hidden" name="id" value={transfer.id} />
                      </ActionForm>
                      <ActionForm
                        action={rejectManualPayment}
                        submitLabel="Reject transfer"
                        variant="danger"
                        pendingLabel="Rejecting..."
                        confirmation={{
                          title: "Reject this transfer?",
                          description: "Reject the submitted receipt and keep the payment unconfirmed? The student will need to make a new valid transfer.",
                          confirmLabel: "Reject transfer",
                        }}
                      >
                        <input type="hidden" name="id" value={transfer.id} />
                        <Field label="Reason for rejection" id={`reject-${transfer.id}`} name="reason" required maxLength={500} />
                      </ActionForm>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <form className="flex flex-wrap items-end gap-3" role="search">
        <div className="space-y-1.5">
          <label htmlFor="status" className="block text-sm font-semibold">Status</label>
          <select id="status" name="status" defaultValue={status ?? ""} className="min-h-11 rounded-control border border-border bg-surface px-3 text-base">
            <option value="">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClass("primary")}>Filter</button>
      </form>

      <div className="overflow-x-auto rounded-card border border-border bg-surface">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-background"><tr className="border-b border-border">
            <th scope="col" className="px-4 py-3 font-semibold">Student</th>
            <th scope="col" className="px-4 py-3 font-semibold">Package</th>
            <th scope="col" className="px-4 py-3 font-semibold">Amount</th>
            <th scope="col" className="px-4 py-3 font-semibold">Status</th>
            <th scope="col" className="px-4 py-3 font-semibold">Created</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => {
              const st = one(r.students);
              return (
                <tr key={r.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3"><div className="font-semibold">{one(st?.profiles ?? null)?.full_name ?? "Student"}</div><div className="break-all text-muted">{st?.matric_no}</div></td>
                  <td className="px-4 py-3"><div>{r.package_name}</div><div className="break-all text-muted">{r.reference}</div></td>
                  <td className="px-4 py-3">{formatNaira(r.amount_kobo)}</td>
                  <td className="px-4 py-3 font-semibold">{r.status}</td>
                  <td className="px-4 py-3">{formatLagos(r.created_at)}</td>
                </tr>
              );
            })}
            {rows.length === 0 ? <tr><td colSpan={5} className="px-4 py-6 text-muted">No payments match.</td></tr> : null}
          </tbody>
        </table>
      </div>
      <nav aria-label="Pagination" className="flex items-center gap-3">
        {page > 1 ? <Link href={href(page - 1)} className={buttonClass("secondary")}>Previous</Link> : null}
        <span className="text-sm text-muted">Page {page} of {pages}</span>
        {page < pages ? <Link href={href(page + 1)} className={buttonClass("secondary")}>Next</Link> : null}
      </nav>
    </div>
  );
}
