import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { ActionForm } from "@/components/action-form";
import { formatNaira } from "@/lib/money";
import { savePackage } from "./actions";
import { PackageFields } from "./package-fields";

export const metadata: Metadata = { title: "Packages" };

export default async function PackagesPage() {
  await requirePermission("billing.manage");
  const supabase = await createClient();
  const [{ data: packages }, { data: subjects }] = await Promise.all([
    supabase.from("packages").select("*, package_subjects(subject_id)").order("created_at", { ascending: false }),
    supabase.from("subjects").select("id, name").order("name"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Packages</h1>
        <p className="mt-1 max-w-prose text-muted">
          Prices, discounts and durations come from here. Students can only buy a package for subjects they are registered and approved for. Changes are audited.
        </p>
      </div>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">New package</h2>
        <ActionForm action={savePackage} submitLabel="Create package">
          <PackageFields subjects={subjects ?? []} />
        </ActionForm>
      </Card>
      <ul className="space-y-4">
        {(packages ?? []).map((p) => (
          <li key={p.id}>
            <Card>
              <details>
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-sm text-muted">
                    {formatNaira(p.price_kobo)}{p.pricing === "per_subject" ? " per subject" : ""}, {p.duration_days} days, {p.is_available ? "available" : "hidden"}
                  </span>
                </summary>
                <div className="mt-4">
                  <ActionForm action={savePackage} submitLabel="Save changes">
                    <PackageFields
                      p={{ ...p, subjectIds: ((p.package_subjects ?? []) as { subject_id: string }[]).map((x) => x.subject_id) }}
                      subjects={subjects ?? []}
                    />
                  </ActionForm>
                </div>
              </details>
            </Card>
          </li>
        ))}
      </ul>
      {(packages ?? []).length === 0 ? <Card><p className="font-semibold">No packages yet.</p><p className="mt-1 text-muted">Students see nothing to buy until you create one.</p></Card> : null}
    </div>
  );
}
