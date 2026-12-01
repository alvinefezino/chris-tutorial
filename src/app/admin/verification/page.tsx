import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { ReviewRow } from "./review-row";

export const metadata: Metadata = { title: "Verification queue" };

type Row = {
  user_id: string;
  matric_no: string | null;
  level: number | null;
  department: string | null;
  updated_at: string;
  profiles: { full_name: string | null; email: string } | { full_name: string | null; email: string }[] | null;
};

export default async function VerificationQueuePage() {
  await requirePermission("verification.review");
  const supabase = await createClient();
  const { data } = await supabase
    .from("students")
    .select("user_id, matric_no, level, department, updated_at, profiles(full_name, email)")
    .eq("verification_status", "pending_verification")
    .order("updated_at", { ascending: true })
    .limit(100);

  const rows = (data ?? []) as unknown as Row[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Verification queue</h1>
        <p className="mt-1 text-muted">Oldest submissions first. Every decision is recorded in the audit log.</p>
      </div>

      {rows.length === 0 ? (
        <Card>
          <p className="font-semibold">No pending applications.</p>
          <p className="mt-1 text-muted">New submissions appear here as soon as students send their matriculation number.</p>
        </Card>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
            return (
              <li key={r.user_id}>
                <Card className="space-y-4">
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <dt className="text-sm text-muted">Name</dt>
                      <dd className="font-semibold break-words">{p?.full_name ?? "Not provided"}</dd>
                    </div>
                    <div>
                      <dt className="text-sm text-muted">Email</dt>
                      <dd className="font-semibold break-all">{p?.email}</dd>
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
