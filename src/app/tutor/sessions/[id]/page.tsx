import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { formatLagos } from "@/lib/dates";
import { getSafeMeetingUrl } from "@/lib/meeting-url";
import { markAttendance, openCheckin } from "./actions";

export const metadata: Metadata = { title: "Roster and attendance" };

type Row = { student_id: string; full_name: string | null; matric_no: string | null; booking_status: string; attendance: string | null };

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const { data: session } = await supabase
    .from("tutorial_sessions")
    .select("id, title, starts_at, ends_at, venue, meeting_url, mode, capacity")
    .eq("id", id)
    .maybeSingle();
  if (!session) notFound();
  const meetingUrl = getSafeMeetingUrl(session.meeting_url);

  const [{ data: roster }, { data: code }] = await Promise.all([supabase.rpc("session_roster", { p_session: id }), supabase.rpc("get_checkin_code", { p_session: id })]);
  const rows = (roster ?? []) as Row[];
  const booked = rows.filter((r) => r.booking_status === "booked");
  const waiting = rows.filter((r) => r.booking_status === "waitlisted");

  return (
    <div className="space-y-6">
      <Link href="/tutor" className="text-sm font-semibold text-accent underline underline-offset-4">Back to tutor area</Link>
      <div>
        <h1 className="text-2xl font-bold">{session.title}</h1>
        <p className="mt-1 text-muted">{formatLagos(session.starts_at)} to {formatLagos(session.ends_at)}</p>
        <p className="text-muted">{session.mode === "physical" ? `In person, ${session.venue}` : meetingUrl ?? "Meeting link unavailable"}</p>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Check-in code</h2>
        <p className="text-sm text-muted">
          Show or read this code during the session. A code only proves the student knows it, so use the roster below for corrections.
          Check-in opens shortly before the start time and closes when the session ends.
        </p>
        <p className="text-4xl font-bold tracking-widest" aria-live="polite">{code ?? "No code yet"}</p>
        <ActionForm
          action={openCheckin}
          submitLabel={code ? "Generate a new code" : "Generate code"}
          variant="secondary"
          confirmation={code ? {
            title: "Generate a new check-in code?",
            description: "The current code will stop working immediately. Students will need the new code to check in.",
            confirmLabel: "Generate new code",
          } : undefined}
        >
          <input type="hidden" name="id" value={id} />
        </ActionForm>
      </Card>

      <section className="space-y-3" aria-labelledby="roster">
        <h2 id="roster" className="text-lg font-semibold">Roster ({booked.length} of {session.capacity})</h2>
        {booked.length === 0 ? (
          <Card><p className="text-muted">No confirmed bookings yet.</p></Card>
        ) : (
          <ul className="space-y-3">
            {booked.map((r) => (
              <li key={r.student_id}>
                <Card className="space-y-3">
                  <div>
                    <p className="font-semibold break-words">{r.full_name ?? "Student"}</p>
                    <p className="text-sm text-muted break-all">{r.matric_no}</p>
                    <p className="text-sm font-semibold">Attendance: {r.attendance ?? "not recorded"}</p>
                  </div>
                  <ActionForm
                    action={markAttendance}
                    submitLabel={r.attendance ? "Correct record" : "Save"}
                    variant="secondary"
                    confirmation={{
                      title: r.attendance ? "Correct this attendance record?" : "Record this attendance?",
                      description: r.attendance
                        ? "Update the student's official attendance record? The change will be logged with the reason entered below."
                        : "Save this as the student's official attendance record?",
                      confirmLabel: r.attendance ? "Correct record" : "Save attendance",
                    }}
                  >
                    <input type="hidden" name="session" value={id} />
                    <input type="hidden" name="student" value={r.student_id} />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label htmlFor={`st-${r.student_id}`} className="block text-sm font-semibold">Status</label>
                        <select id={`st-${r.student_id}`} name="status" defaultValue={r.attendance ?? "present"} className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base">
                          <option value="present">Present</option>
                          <option value="late">Late</option>
                          <option value="absent">Absent</option>
                          <option value="excused">Excused</option>
                        </select>
                      </div>
                      <Field label={r.attendance ? "Reason (required to correct)" : "Note (optional)"} id={`rs-${r.student_id}`} name="reason" />
                    </div>
                  </ActionForm>
                </Card>
              </li>
            ))}
          </ul>
        )}
        {waiting.length > 0 ? <p className="text-sm text-muted">{waiting.length} on the waiting list.</p> : null}
      </section>
    </div>
  );
}
