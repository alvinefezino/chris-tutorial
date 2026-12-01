import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Verify student ID" };

type Result = { full_name: string | null; matric_no: string | null; level: number | null; is_carryover: boolean; verification_status: VerificationStatus };

export default async function VerifyIdPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[a-f0-9]{48}$/.test(token);
  let rows: Result[] = [];
  let forbidden = false;

  if (valid) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("verify_id_token", { p_token: token });
    if (error) forbidden = true;
    else rows = (data ?? []) as Result[];
  }
  const r = rows[0];

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Verify student ID</h1>
      <Card className="space-y-3" role={r && !forbidden ? "status" : "alert"}>
        {forbidden ? (
          <p className="font-semibold text-danger">Your account is not allowed to verify student IDs.</p>
        ) : !r ? (
          <>
            <p className="font-semibold text-danger">This code is invalid, expired or revoked.</p>
            <p className="text-muted">Ask the student to generate a new QR code.</p>
          </>
        ) : (
          <>
            <StatusBadge status={r.verification_status} />
            <p className="text-xl font-bold break-words">{r.full_name}</p>
            <p className="font-semibold break-all">{r.matric_no}</p>
            <p className="text-muted">{r.is_carryover ? "Carryover student" : `${r.level}-level student`}</p>
          </>
        )}
      </Card>
    </div>
  );
}
