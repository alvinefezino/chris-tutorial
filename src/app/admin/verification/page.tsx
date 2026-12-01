import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { FeedbackAlert } from "@/components/ui/alert";
import { ReviewRow } from "./review-row";

export const metadata: Metadata = { title: "Verification queue" };

type Row = {
  user_id: string;
  matric_no: string | null;
  level: number | null;
  department: string | null;
  updated_at: string;
  full_name: string | null;
  email: string;
};

export default async function VerificationQueuePage() {
  await requirePermission("verification.review");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_verification_queue");

  const rows = (data ?? []) as Row[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Verification queue</h1>
        <p className="mt-1 text-muted">Oldest submissions first. Every decision is recorded in the audit log.</p>
      </div>

      {error ? (
        <FeedbackAlert heading="Queue could not be loaded">
          Refresh the page or contact an administrator if this continues.
        </FeedbackAlert>
      ) : rows.length === 0 ? (
        <Card>
          <p className="font-semibold">No pending applications.</p>
          <p className="mt-1 text-muted">
            Students must submit their details from Dashboard &gt; Verification before an application appears here.
            Newly created accounts that have not submitted a matriculation number are not yet pending review.
          </p>
        </Card>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            return (
              <li key={r.user_id}>
                <Card className="space-y-4">
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <dt className="text-sm text-muted">Name</dt>
                      <dd className="font-semibold break-words">{r.full_name ?? "Not provided"}</dd>
                    </div>
                    <div>
                      <dt className="text-sm text-muted">Email</dt>
                      <dd className="font-semibold break-all">{r.email}</dd>
                    </div>
                    <div>
                      <dt className="text-sm text-muted">Matriculation number</dt>
                      <dd className="font-semibold break-all">{r.matric_no}</dd>
                    </div>
                    <div>
                      <dt className="text-sm text-muted">Submitted</dt>
                      <dd className="font-semibold">{new Date(r.updated_at).toLocaleString("en-NG")}</dd>
                    </div>
                  </dl>
                  <ReviewRow studentId={r.user_id} />
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
