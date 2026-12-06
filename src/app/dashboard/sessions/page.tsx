import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { formatLagos } from "@/lib/dates";
import { getSafeMeetingUrl } from "@/lib/meeting-url";
import { nowIso } from "@/lib/time";
import { one } from "@/lib/utils";
import { bookSession, cancelBooking, checkIn } from "./actions";

export const metadata: Metadata = { title: "Sessions" };

export default async function StudentSessionsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const now = nowIso();
  const [{ data: sessions }, { data: bookings }] = await Promise.all([
    supabase
      .from("tutorial_sessions")
      .select("id, title, starts_at, ends_at, mode, venue, meeting_url, capacity, is_compulsory, subjects(name)")
      .gte("ends_at", now)
      .order("starts_at")
      .limit(50),
    supabase.from("session_bookings").select("session_id, status").eq("student_id", user.id),
  ]);
  const byId = new Map((bookings ?? []).map((b) => [b.session_id, b.status]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Sessions</h1>
        <p className="mt-1 text-muted">Upcoming tutorials for subjects you are registered for. Times are West Africa Time.</p>
      </div>

      {(sessions ?? []).length === 0 ? (
        <Card>
          <p className="font-semibold">No upcoming sessions.</p>
          <p className="mt-1 text-muted">Sessions appear here once your subject registration is approved and tutors schedule them.</p>
        </Card>
      ) : (
        <ul className="space-y-4">
          {(sessions ?? []).map((s) => {
            const status = byId.get(s.id);
            const active = status === "booked" || status === "waitlisted";
            const meetingUrl = getSafeMeetingUrl(s.meeting_url);
            return (
              <li key={s.id}>
                <Card className="space-y-3">
                  <div className="space-y-1">
                    <p className="text-sm text-muted">{one(s.subjects as { name: string } | { name: string }[] | null)?.name}</p>
                    <h2 className="text-lg font-semibold">{s.title}</h2>
                    <p className="text-sm">{formatLagos(s.starts_at)} to {formatLagos(s.ends_at)}</p>
                    <p className="text-sm text-muted">
                      {s.mode === "physical" ? `In person, ${s.venue}` : "Online"}. Capacity {s.capacity}.
                      {s.is_compulsory ? " Compulsory." : ""}
                    </p>
                    {status === "booked" && s.mode === "online" && meetingUrl ? (
                      <p className="text-sm break-all">
                        Meeting link: <a className="font-semibold text-accent underline underline-offset-4" href={meetingUrl} rel="noopener noreferrer" target="_blank">{meetingUrl}</a>
                      </p>
                    ) : null}
                  </div>
                  {status ? <p className="text-sm font-semibold">{status === "booked" ? "You have a place." : status === "waitlisted" ? "On the waiting list." : "Cancelled."}</p> : null}

                  {active ? (
                    <ActionForm
                      action={cancelBooking}
                      submitLabel={status === "waitlisted" ? "Leave waiting list" : "Cancel booking"}
                      variant="secondary"
                      pendingLabel="Cancelling..."
                      confirmation={{
                        title: status === "waitlisted" ? "Leave the waiting list?" : "Cancel this booking?",
                        description: status === "waitlisted"
                          ? "Remove your place from the waiting list?"
                          : "Release your place in this session? A waiting-list student may take it, and cancellation may not be available again.",
                        confirmLabel: status === "waitlisted" ? "Leave waiting list" : "Cancel booking",
                      }}
                    >
                      <input type="hidden" name="session" value={s.id} />
                    </ActionForm>
                  ) : (
                    <ActionForm action={bookSession} submitLabel="Book a place" pendingLabel="Booking...">
                      <input type="hidden" name="session" value={s.id} />
                    </ActionForm>
                  )}

                  {status === "booked" ? (
                    <details>
                      <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-accent">Check in with your tutor&apos;s code</summary>
                      <ActionForm
                        action={checkIn}
                        submitLabel="Check in"
                        pendingLabel="Checking in..."
                        className="mt-3"
                        confirmation={{
                          title: "Record your attendance?",
                          description: "Submit this code to record your attendance for the session?",
                          confirmLabel: "Check in",
                        }}
                      >
                        <input type="hidden" name="session" value={s.id} />
                        <Field label="6-digit code" id={`code-${s.id}`} name="code" inputMode="numeric" autoComplete="off" maxLength={6} required />
                      </ActionForm>
                    </details>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
