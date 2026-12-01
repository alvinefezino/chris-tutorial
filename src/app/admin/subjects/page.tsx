import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { ActionForm } from "@/components/action-form";
import { saveSubject } from "./actions";
import { SubjectFields } from "./subject-fields";

export const metadata: Metadata = { title: "Subjects" };

export default async function AdminSubjectsPage() {
  await requirePermission("subjects.manage");
  const supabase = await createClient();
  const { data: subjects } = await supabase.from("subjects").select("*").order("name");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Subjects</h1>
        <p className="mt-1 text-muted">Changes are recorded in the audit log.</p>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Add a subject</h2>
        <ActionForm action={saveSubject} submitLabel="Add subject">
          <SubjectFields />
        </ActionForm>
      </Card>

      <ul className="space-y-4">
        {(subjects ?? []).map((s) => (
          <li key={s.id}>
            <Card>
              <details>
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    {s.name} <span className="font-normal text-muted">({s.code})</span>
                  </span>
                  <span className="text-sm text-muted">
                    {s.is_available ? "Open" : "Closed"}
                    {s.requires_approval ? ", needs approval" : ""}
                  </span>
                </summary>
                <div className="mt-4">
                  <ActionForm action={saveSubject} submitLabel="Save changes">
                    <SubjectFields s={s} />
                  </ActionForm>
                </div>
              </details>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
