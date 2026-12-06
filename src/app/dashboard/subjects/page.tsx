import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { ActionForm } from "@/components/action-form";
import { buttonClass } from "@/components/ui/button";
import { formatLagos } from "@/lib/dates";
import { registerSubject, withdrawSubject } from "./actions";

export const metadata: Metadata = { title: "Subjects" };

const statusLabel: Record<string, string> = {
  pending: "Waiting for approval",
  approved: "Registered",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

async function loadOpenPeriods(supabase: Awaited<ReturnType<typeof createClient>>) {
  const now = new Date().toISOString();
  const { data } = await supabase
    .from("registration_periods")
    .select("id, label, subject_id, level, opens_at, closes_at, late_closes_at, late_fee_kobo")
    .or(`late_closes_at.gt.${now},and(late_closes_at.is.null,closes_at.gt.${now})`)
    .order("closes_at");
  return data ?? [];
}

export default async function SubjectsPage() {
  const user = await requireUser();
  const supabase = await createClient();

  const [{ data: student }, { data: subjects }, { data: regs }, periods] = await Promise.all([
    supabase.from("students").select("verification_status, level, is_carryover").eq("user_id", user.id).maybeSingle(),
    supabase.from("subjects").select("id, code, name, description, levels, requires_approval").eq("is_available", true).order("name"),
    supabase.from("subject_registrations").select("subject_id, status, is_late, decision_reason").eq("student_id", user.id),
    loadOpenPeriods(supabase),
  ]);

  if (student?.verification_status !== "verified") {
    return (
      <div className="max-w-xl space-y-4">
        <h1 className="text-2xl font-bold">Subjects</h1>
        <Card>
          <p className="font-semibold">Verify your student record first.</p>
          <p className="mt-1 text-muted">Subject registration opens once staff verify your matriculation number.</p>
          <Link href="/dashboard/verification" className={buttonClass("primary", "md", "mt-4")}>
            Go to verification
          </Link>
        </Card>
      </div>
    );
  }

  const byId = new Map((regs ?? []).map((r) => [r.subject_id, r]));
  const activePeriods = periods;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Subjects</h1>
        <p className="mt-1 text-muted">Registering a subject does not give paid access. Subscriptions are separate.</p>
      </div>

      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Registration windows</h2>
        {activePeriods.length === 0 ? (
          <p className="text-muted">No registration window is open or scheduled. Staff will announce the next one.</p>
        ) : (
          <ul className="space-y-2">
            {activePeriods.map((p) => (
              <li key={p.id} className="text-sm">
                <span className="font-semibold">{p.label}</span>: {formatLagos(p.opens_at)} to {formatLagos(p.closes_at)}
                {p.late_closes_at
                  ? `. Late registration until ${formatLagos(p.late_closes_at)}${p.late_fee_kobo ? ` with a fee of NGN ${(p.late_fee_kobo / 100).toLocaleString("en-NG")}` : ""}.`
                  : "."}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ul className="grid gap-4 md:grid-cols-2">
        {(subjects ?? []).map((s) => {
          const reg = byId.get(s.id);
          const active = reg && (reg.status === "pending" || reg.status === "approved");
          return (
            <li key={s.id}>
              <Card className="space-y-3">
                <div>
                  <p className="text-sm text-muted">{s.code}</p>
                  <h2 className="text-lg font-semibold">{s.name}</h2>
                  {s.description ? <p className="mt-1 text-muted">{s.description}</p> : null}
                </div>
                {reg ? (
                  <p className="text-sm font-semibold">
                    Status: {statusLabel[reg.status]}
                    {reg.is_late && active ? " (late registration)" : ""}
                    {reg.status === "rejected" && reg.decision_reason ? `. Reason: ${reg.decision_reason}` : ""}
                  </p>
                ) : null}
                {active ? (
                  <ActionForm
                    action={withdrawSubject}
                    submitLabel="Withdraw"
                    variant="secondary"
                    pendingLabel="Withdrawing..."
                    confirmation={{
                      title: "Withdraw from this subject?",
                      description: "Remove your active registration for this subject? You may need to register again if you want to continue.",
                      confirmLabel: "Withdraw",
                    }}
                  >
                    <input type="hidden" name="subject" value={s.id} />
                  </ActionForm>
                ) : (
                  <ActionForm action={registerSubject} submitLabel="Register" pendingLabel="Registering...">
                    <input type="hidden" name="subject" value={s.id} />
                    {s.requires_approval ? <p className="text-sm text-muted">Needs staff approval.</p> : null}
                  </ActionForm>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
      {(subjects ?? []).length === 0 ? (
        <Card>
          <p className="font-semibold">No subjects are open yet.</p>
          <p className="mt-1 text-muted">Administrators publish subjects here.</p>
        </Card>
      ) : null}
    </div>
  );
}
