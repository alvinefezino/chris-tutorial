import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { formatLagos } from "@/lib/dates";
import { createWindow, deleteWindow } from "./actions";

export const metadata: Metadata = { title: "Registration windows" };

export default async function WindowsPage() {
  await requirePermission("subjects.manage");
  const supabase = await createClient();
  const [{ data: periods }, { data: subjects }] = await Promise.all([
    supabase.from("registration_periods").select("*, subjects(name)").order("opens_at", { ascending: false }),
    supabase.from("subjects").select("id, name").order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Registration windows</h1>
        <p className="mt-1 text-muted">All times are West Africa Time. A window with no subject applies to every subject.</p>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">New window</h2>
        <ActionForm action={createWindow} submitLabel="Create window">
          <Field label="Label" id="label" required />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="subject_id" className="block text-sm font-semibold">Subject</label>
              <select id="subject_id" name="subject_id" className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                <option value="">All subjects</option>
                {(subjects ?? []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="level" className="block text-sm font-semibold">Level</label>
              <select id="level" name="level" className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                <option value="">All levels</option>
                <option value="100">100</option>
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Opens" id="opens_at" type="datetime-local" required />
            <Field label="Closes" id="closes_at" type="datetime-local" required />
            <Field label="Late registration ends" id="late_closes_at" type="datetime-local" />
          </div>
          <Field label="Late fee (NGN)" id="late_fee_naira" type="number" min={0} step={1} defaultValue={0} />
        </ActionForm>
      </Card>

      <ul className="space-y-3">
        {(periods ?? []).map((p) => {
          const subj = Array.isArray(p.subjects) ? p.subjects[0] : p.subjects;
          return (
            <li key={p.id}>
              <Card className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-semibold">{p.label}</p>
                  <p className="text-sm text-muted">
                    {subj?.name ?? "All subjects"}, {p.level ? `level ${p.level}` : "all levels"}
                  </p>
                  <p className="text-sm">
                    {formatLagos(p.opens_at)} to {formatLagos(p.closes_at)}
                    {p.late_closes_at ? `, late until ${formatLagos(p.late_closes_at)}` : ""}
                  </p>
                </div>
                <ActionForm action={deleteWindow} submitLabel="Delete" variant="danger" pendingLabel="Deleting...">
                  <input type="hidden" name="id" value={p.id} />
                </ActionForm>
              </Card>
            </li>
          );
        })}
      </ul>
      {(periods ?? []).length === 0 ? (
        <Card>
          <p className="font-semibold">No windows yet.</p>
          <p className="mt-1 text-muted">Students cannot register until you create one.</p>
        </Card>
      ) : null}
    </div>
  );
}
