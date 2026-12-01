import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { formatLagos } from "@/lib/dates";
import { one } from "@/lib/utils";

export const metadata: Metadata = { title: "Attendance" };

type Row = {
  id: string;
  status: "present" | "late" | "absent" | "excused";
  source: string;
  checked_in_at: string | null;
  tutorial_sessions: { title: string; starts_at: string; subjects: { name: string } | { name: string }[] | null } | { title: string; starts_at: string; subjects: { name: string } | { name: string }[] | null }[] | null;
};

const label = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" } as const;

export default async function AttendancePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("attendance_records")
    .select("id, status, source, checked_in_at, tutorial_sessions(title, starts_at, subjects(name))")
    .eq("student_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as unknown as Row[];
  const count = (s: Row["status"]) => rows.filter((r) => r.status === s).length;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Attendance</h1>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["present", "late", "absent", "excused"] as const).map((s) => (
          <Card key={s}>
            <dt className="text-sm text-muted">{label[s]}</dt>
            <dd className="text-2xl font-bold">{count(s)}</dd>
          </Card>
        ))}
      </dl>
      {rows.length === 0 ? (
        <Card><p className="text-muted">No attendance recorded yet.</p></Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const s = one(r.tutorial_sessions);
            return (
              <li key={r.id}>
                <Card className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{s?.title}</p>
                    <p className="text-sm text-muted">{one(s?.subjects ?? null)?.name}, {s ? formatLagos(s.starts_at) : ""}</p>
                  </div>
                  <p className="text-sm font-semibold">{label[r.status]}{r.source === "checkin" ? ", checked in" : ""}</p>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
