import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { formatLagos } from "@/lib/dates";
import { DecisionForm } from "./decision-form";

export const metadata: Metadata = { title: "Registration approvals" };

type Row = {
  id: string;
  is_late: boolean;
  created_at: string;
  subjects: { name: string; code: string } | { name: string; code: string }[] | null;
  students: { matric_no: string | null; profiles: { full_name: string | null } | { full_name: string | null }[] | null } | null;
};

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export default async function RegistrationsPage() {
  await requirePermission("registrations.approve");
  const supabase = await createClient();
  const { data } = await supabase
    .from("subject_registrations")
    .select("id, is_late, created_at, subjects(name, code), students(matric_no, profiles(full_name))")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(100);
  const rows = (data ?? []) as unknown as Row[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Registration approvals</h1>
        <p className="mt-1 text-muted">Subjects that need approval and late registrations. Oldest first.</p>
      </div>
      {rows.length === 0 ? (
        <Card>
          <p className="font-semibold">Nothing waiting.</p>
          <p className="mt-1 text-muted">Pending registrations appear here.</p>
        </Card>
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            const subj = one(r.subjects);
            const prof = one(r.students?.profiles ?? null);
            return (
              <li key={r.id}>
                <Card className="space-y-4">
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div><dt className="text-sm text-muted">Student</dt><dd className="font-semibold break-words">{prof?.full_name ?? "Not provided"}</dd></div>
                    <div><dt className="text-sm text-muted">Matriculation number</dt><dd className="font-semibold break-all">{r.students?.matric_no}</dd></div>
                    <div><dt className="text-sm text-muted">Subject</dt><dd className="font-semibold">{subj?.name} ({subj?.code})</dd></div>
                    <div><dt className="text-sm text-muted">Requested</dt><dd className="font-semibold">{formatLagos(r.created_at)}{r.is_late ? ", late" : ""}</dd></div>
                  </dl>
                  <DecisionForm id={r.id} />
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
