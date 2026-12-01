import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { formatLagos } from "@/lib/dates";
import { one } from "@/lib/utils";
import { proposeSession } from "./actions";

export const metadata: Metadata = { title: "Tutor" };

const label: Record<string, string> = { proposed: "Waiting for approval", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" };

export default async function TutorPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: mine }, { data: sessions }] = await Promise.all([
    supabase.from("tutor_subjects").select("subject_id, subjects(name)").eq("tutor_id", user.id),
    supabase
      .from("tutorial_sessions")
      .select("id, title, starts_at, ends_at, mode, venue, status, decision_reason, subjects(name)")
      .eq("tutor_id", user.id)
      .order("starts_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Tutor area</h1>
        <Link href="/tutor/profile" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-semibold hover:bg-background">
          Edit my public profile
        </Link>
      </div>

      <Card>
        <h2 className="mb-1 text-lg font-semibold">Propose a session</h2>
        <p className="mb-4 text-sm text-muted">Administrators approve the schedule and assign the venue or meeting link. All times are West Africa Time.</p>
        {(mine ?? []).length === 0 ? (
          <p className="text-muted">You have no assigned subjects yet. Ask an administrator to assign them.</p>
        ) : (
          <ActionForm action={proposeSession} submitLabel="Send proposal" pendingLabel="Sending...">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="subject" className="block text-sm font-semibold">Subject</label>
                <select id="subject" name="subject" required className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                  {(mine ?? []).map((m) => (
                    <option key={m.subject_id} value={m.subject_id}>{one(m.subjects as { name: string } | { name: string }[] | null)?.name}</option>
                  ))}
                </select>
              </div>
              <Field label="Title" id="title" required />
              <Field label="Starts" id="starts" type="datetime-local" required />
              <Field label="Ends" id="ends" type="datetime-local" required />
              <div className="space-y-1.5">
                <label htmlFor="mode" className="block text-sm font-semibold">Format</label>
                <select id="mode" name="mode" className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                  <option value="physical">In person</option>
                  <option value="online">Online</option>
                </select>
              </div>
              <Field label="Capacity" id="capacity" type="number" min={1} defaultValue={50} required />
              <Field label="Preferred venue (optional)" id="venue" />
              <Field label="Meeting link (optional)" id="url" type="url" />
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="compulsory" className="size-5" />
              Compulsory for every student registered for the subject
            </label>
          </ActionForm>
        )}
      </Card>

      <section className="space-y-3" aria-labelledby="mine">
        <h2 id="mine" className="text-lg font-semibold">Your sessions</h2>
        {(sessions ?? []).length === 0 ? (
          <Card><p className="text-muted">No sessions yet.</p></Card>
        ) : (
          <ul className="space-y-3">
            {(sessions ?? []).map((s) => (
              <li key={s.id}>
                <Card className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-semibold">{s.title}</p>
                    <p className="text-sm text-muted">{one(s.subjects as { name: string } | { name: string }[] | null)?.name}</p>
                    <p className="text-sm">{formatLagos(s.starts_at)} to {formatLagos(s.ends_at)}</p>
                    <p className="text-sm font-semibold">{label[s.status]}{s.decision_reason ? `: ${s.decision_reason}` : ""}</p>
                  </div>
                  {s.status === "approved" ? (
                    <Link href={`/tutor/sessions/${s.id}`} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-semibold hover:bg-background">
                      Roster and attendance
                    </Link>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
