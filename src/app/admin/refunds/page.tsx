import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui/field";
import { formatNaira } from "@/lib/money";
import { formatLagos } from "@/lib/dates";
import { one } from "@/lib/utils";
import { RefundDecision } from "./decision-form";
import { markRefundProcessed } from "./actions";

export const metadata: Metadata = { title: "Refunds and disputes" };

type Row = {
  id: string; status: string; reason: string; review_note: string | null; created_at: string;
  payments: { reference: string; amount_kobo: number; package_name: string } | { reference: string; amount_kobo: number; package_name: string }[] | null;
  students: { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null } | { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null }[] | null;
};

export default async function RefundsPage() {
  await requirePermission("refunds.process");
  const supabase = await createClient();
  const [{ data }, { data: disputes }] = await Promise.all([
    supabase
      .from("refund_requests")
      .select("id, status, reason, review_note, created_at, payments(reference, amount_kobo, package_name), students(matric_no, profiles(full_name))")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("payment_disputes").select("id, dispute_id, reference, status, amount_kobo, created_at").order("created_at", { ascending: false }).limit(50),
  ]);
  const rows = (data ?? []) as unknown as Row[];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Refunds and disputes</h1>
        <p className="mt-1 max-w-prose text-muted">Approve or reject refund requests here. Send approved refunds manually; record the bank reference only after the transfer is complete. Nothing here is decided by the AI assistant.</p>
      </div>

      <section className="space-y-3" aria-labelledby="rf">
        <h2 id="rf" className="text-lg font-semibold">Refund requests</h2>
        {rows.length === 0 ? (
          <Card><p className="text-muted">No refund requests.</p></Card>
        ) : (
          <ul className="space-y-4">
            {rows.map((r) => {
              const p = one(r.payments);
              const st = one(r.students);
              return (
                <li key={r.id}>
                  <Card className="space-y-3">
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div><dt className="text-sm text-muted">Student</dt><dd className="font-semibold">{one(st?.profiles ?? null)?.full_name ?? "Student"} <span className="break-all font-normal text-muted">{st?.matric_no}</span></dd></div>
                      <div><dt className="text-sm text-muted">Payment</dt><dd className="font-semibold">{p?.package_name}, {p ? formatNaira(p.amount_kobo) : ""}</dd></div>
                      <div className="sm:col-span-2"><dt className="text-sm text-muted">Reason given</dt><dd>{r.reason}</dd></div>
                      <div><dt className="text-sm text-muted">Requested</dt><dd>{formatLagos(r.created_at)}</dd></div>
                      <div><dt className="text-sm text-muted">Status</dt><dd className="font-semibold">{r.status}{r.review_note ? `: ${r.review_note}` : ""}</dd></div>
                    </dl>
                    {r.status === "requested" ? <RefundDecision id={r.id} /> : null}
                    {r.status === "approved" || r.status === "failed" || r.status === "processing" ? (
                      <ActionForm
                        action={markRefundProcessed}
                        submitLabel="Record manual refund"
                        variant="secondary"
                        pendingLabel="Recording..."
                        confirmation={{
                          title: "Record this refund as complete?",
                          description: "Mark this refund as processed using the bank reference below? This records completion of the manual payment.",
                          confirmLabel: "Record refund",
                        }}
                      >
                        <input type="hidden" name="id" value={r.id} />
                        <Field label="Bank transfer reference" id={`refund-reference-${r.id}`} name="external_reference" required maxLength={120} />
                      </ActionForm>
                    ) : null}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="dp">
        <h2 id="dp" className="text-lg font-semibold">Disputes</h2>
        {(disputes ?? []).length === 0 ? (
          <Card><p className="text-muted">No dispute records yet. Historical dispute records remain available here.</p></Card>
        ) : (
          <ul className="space-y-3">
            {(disputes ?? []).map((d) => (
              <li key={d.id}>
                <Card className="text-sm">
                  <p className="font-semibold">Dispute {d.dispute_id}: {d.status}</p>
                  <p className="break-all text-muted">Payment {d.reference ?? "unknown"}{d.amount_kobo ? `, ${formatNaira(d.amount_kobo)}` : ""}, {formatLagos(d.created_at)}</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
