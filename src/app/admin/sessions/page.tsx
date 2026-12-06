import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { formatLagos } from "@/lib/dates";
import { nowIso } from "@/lib/time";
import { one } from "@/lib/utils";
import { SessionDecision } from "./decision-form";
import { cancelSessionAction, rescheduleSession } from "./actions";

export const metadata: Metadata = { title: "Tutorial sessions" };

type Row = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  mode: "physical" | "online";
  venue: string | null;
  meeting_url: string | null;
  capacity: number;
  is_compulsory: boolean;
  status: string;
  subjects: { name: string } | { name: string }[] | null;
  tutor: { full_name: string | null } | { full_name: string | null }[] | null;
};

const SELECT = "id, title, starts_at, ends_at, mode, venue, meeting_url, capacity, is_compulsory, status, subjects(name), tutor:profiles!tutor_id(full_name)";

function Summary({ r }: { r: Row }) {
  return (
    <div className="space-y-1">
      <p className="font-semibold">{r.title}</p>
      <p className="text-sm text-muted">
        {one(r.subjects)?.name} with {one(r.tutor)?.full_name ?? "tutor"}
      </p>
      <p className="text-sm">
        {formatLagos(r.starts_at)} to {formatLagos(r.ends_at)}
      </p>
      <p className="text-sm text-muted">
        {r.mode === "physical" ? `In person${r.venue ? `, ${r.venue}` : ", venue not set"}` : "Online"}, capacity {r.capacity}
        {r.is_compulsory ? ", compulsory for registered students" : ""}
      </p>
    </div>
  );
}

export default async function AdminSessionsPage() {
  await requirePermission("tutors.manage");
  const supabase = await createClient();
  const now = nowIso();
  const [{ data: proposed }, { data: upcoming }] = await Promise.all([
    supabase.from("tutorial_sessions").select(SELECT).eq("status", "proposed").order("starts_at"),
    supabase.from("tutorial_sessions").select(SELECT).eq("status", "approved").gte("ends_at", now).order("starts_at").limit(100),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Tutorial sessions</h1>

      <section className="space-y-3" aria-labelledby="proposed">
        <h2 id="proposed" className="text-lg font-semibold">Awaiting decision</h2>
        {((proposed ?? []) as unknown as Row[]).length === 0 ? (
          <Card><p className="text-muted">No proposals waiting. Clashes with approved sessions are blocked when you approve.</p></Card>
        ) : (
          <ul className="space-y-4">
            {((proposed ?? []) as unknown as Row[]).map((r) => (
              <li key={r.id}>
                <Card className="space-y-4">
                  <Summary r={r} />
                  <SessionDecision id={r.id} mode={r.mode} venue={r.venue} url={r.meeting_url} />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="upcoming">
        <h2 id="upcoming" className="text-lg font-semibold">Approved and upcoming</h2>
        {((upcoming ?? []) as unknown as Row[]).length === 0 ? (
          <Card><p className="text-muted">Nothing scheduled.</p></Card>
        ) : (
          <ul className="space-y-4">
            {((upcoming ?? []) as unknown as Row[]).map((r) => (
              <li key={r.id}>
                <Card className="space-y-3">
                  <Summary r={r} />
                  <details>
                    <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-accent">Reschedule or cancel</summary>
                    <div className="mt-3 space-y-6">
                      <ActionForm action={rescheduleSession} submitLabel="Save new time" variant="secondary">
                        <input type="hidden" name="id" value={r.id} />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Starts" id={`s-${r.id}`} name="starts" type="datetime-local" required />
                          <Field label="Ends" id={`e-${r.id}`} name="ends" type="datetime-local" required />
                          <Field label="Venue" id={`v-${r.id}`} name="venue" defaultValue={r.venue ?? ""} />
                          <Field label="Meeting link" id={`u-${r.id}`} name="url" type="url" defaultValue={r.meeting_url ?? ""} />
                        </div>
                      </ActionForm>
                      <ActionForm
                        action={cancelSessionAction}
                        submitLabel="Cancel session"
                        variant="danger"
                        pendingLabel="Cancelling..."
                        confirmation={{
                          title: "Cancel this session?",
                          description: "Cancel the session for all booked students? They will no longer be able to attend or check in.",
                          confirmLabel: "Cancel session",
                        }}
                      >
                        <input type="hidden" name="id" value={r.id} />
                        <Field label="Reason for cancelling" id={`c-${r.id}`} name="reason" required />
                      </ActionForm>
                    </div>
                  </details>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
