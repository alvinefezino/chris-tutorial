import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { hasPermission, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { FeedbackAlert } from "@/components/ui/alert";
import { ActionForm } from "@/components/action-form";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";
import { formatLagos } from "@/lib/dates";
import { grantExtension } from "../../registrations/actions";
import { revokeIdTokens } from "./actions";
import { setAccountActive } from "../../users/actions";

export const metadata: Metadata = { title: "Student record" };

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("records.view");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: students, error: studentError }, { data: regs, error: registrationsError }, canExtend, canWrite] = await Promise.all([
    supabase.rpc("get_admin_student_record", { p_student: id }),
    supabase
      .from("subject_registrations")
      .select("id, status, is_late, created_at, subject_id, subjects(name, code)")
      .eq("student_id", id)
      .order("created_at", { ascending: false }),
    hasPermission("registrations.approve"),
    hasPermission("records.write"),
  ]);
  if (studentError) {
    return (
      <div className="space-y-4">
        <Link href="/admin/students" className="text-sm font-semibold text-accent underline underline-offset-4">Back to students</Link>
        <FeedbackAlert heading="Student profile could not be loaded">
          Refresh the page. If this continues, confirm the latest database migration has been applied.
        </FeedbackAlert>
      </div>
    );
  }
  const s = students?.[0];
  if (!s) notFound();
  const isActive = s.is_active;
  let photoUrl: string | null = null;
  if (s.avatar_path) {
    const { data } = await supabase.storage.from("student-photos").createSignedUrl(s.avatar_path, 60 * 60);
    photoUrl = data?.signedUrl ?? null;
  }

  return (
    <div className="space-y-6">
      <Link href="/admin/students" className="text-sm font-semibold text-accent underline underline-offset-4">Back to students</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold break-words">{s.full_name ?? s.email}</h1>
        <StatusBadge status={s.verification_status as VerificationStatus} />
      </div>

      <Card>
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" className="mb-4 size-24 rounded-full border border-border object-cover" />
        ) : null}
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-sm text-muted">Email</dt><dd className="font-semibold break-all">{s.email}</dd></div>
          <div><dt className="text-sm text-muted">Phone</dt><dd className="font-semibold">{s.phone ?? "Not provided"}</dd></div>
          <div><dt className="text-sm text-muted">Matriculation number</dt><dd className="font-semibold break-all">{s.matric_no ?? "Not submitted"}</dd></div>
          <div><dt className="text-sm text-muted">Type</dt><dd className="font-semibold">{s.is_carryover ? "Carryover" : s.level ? `${s.level}-level` : "Not set"}</dd></div>
          <div><dt className="text-sm text-muted">Department</dt><dd className="font-semibold">{s.department ?? "Not set"}</dd></div>
          <div><dt className="text-sm text-muted">Programme</dt><dd className="font-semibold">{s.programme ?? "Not set"}</dd></div>
          {s.verified_at ? <div><dt className="text-sm text-muted">Verified</dt><dd className="font-semibold">{formatLagos(s.verified_at)}</dd></div> : null}
          {s.verification_reason ? <div><dt className="text-sm text-muted">Reason</dt><dd className="font-semibold">{s.verification_reason}</dd></div> : null}
        </dl>
      </Card>

      {canWrite ? (
        <Card className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Account access</h2>
            <p className="mt-1 text-sm text-muted">
              This account is {isActive ? "active" : "deactivated"}. Deactivation blocks sign-in and portal permissions but retains student and payment history.
            </p>
          </div>
          <ActionForm
            action={setAccountActive}
            submitLabel={isActive ? "Deactivate account" : "Reactivate account"}
            pendingLabel={isActive ? "Deactivating..." : "Reactivating..."}
            variant={isActive ? "danger" : "secondary"}
            confirmation={isActive ? {
              title: "Deactivate this student account?",
              description: "The student will no longer be able to sign in. Their academic and payment history will be retained, and you can reactivate the account later.",
              confirmLabel: "Deactivate account",
            } : undefined}
          >
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="active" value={isActive ? "false" : "true"} />
          </ActionForm>
        </Card>
      ) : null}

      {canWrite && s.verification_status === "verified" ? (
        <Card className="space-y-2">
          <h2 className="text-lg font-semibold">Digital ID</h2>
          <p className="text-sm text-muted">Revoke every active QR code for this student, for example after a lost phone.</p>
          <ActionForm action={revokeIdTokens} submitLabel="Revoke ID codes" variant="danger" pendingLabel="Revoking...">
            <input type="hidden" name="id" value={id} />
          </ActionForm>
        </Card>
      ) : null}

      <section className="space-y-3" aria-labelledby="regs">
        <h2 id="regs" className="text-lg font-semibold">Subject registrations</h2>
        {registrationsError ? (
          <FeedbackAlert heading="Subject registrations could not be loaded">
            Refresh the page or contact an administrator if this continues.
          </FeedbackAlert>
        ) : null}
        {(regs ?? []).length === 0 ? (
          <Card><p className="text-muted">No registrations yet.</p></Card>
        ) : (
          <ul className="space-y-3">
            {(regs ?? []).map((r) => {
              const subj = one(r.subjects as { name: string; code: string } | { name: string; code: string }[] | null);
              return (
                <li key={r.id}>
                  <Card className="space-y-3">
                    <p className="font-semibold">{subj?.name} ({subj?.code}): {r.status}{r.is_late ? ", late" : ""}</p>
                    {canExtend && r.status !== "approved" && r.status !== "pending" ? (
                      <ActionForm
                        action={grantExtension}
                        submitLabel="Grant extension"
                        variant="secondary"
                        confirmation={{
                          title: "Grant this registration extension?",
                          description: "Apply the new registration deadline to this student? This changes the registration window for the selected subject.",
                          confirmLabel: "Grant extension",
                        }}
                      >
                        <input type="hidden" name="student" value={id} />
                        <input type="hidden" name="subject" value={r.subject_id} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Allow registration until" id={`until-${r.id}`} name="until" type="datetime-local" required />
                          <Field label="Reason" id={`reason-${r.id}`} name="reason" required />
                        </div>
                      </ActionForm>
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
