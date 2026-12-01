import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";
import { getRoles, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveStudentProfile } from "./actions";

export const metadata: Metadata = { title: "My profile" };

export default async function StudentProfilePage() {
  const user = await requireUser();
  const roles = await getRoles();
  if (!roles.includes("student")) redirect("/dashboard");

  const supabase = await createClient();
  const [{ data: profile, error: profileError }, { data: student, error: studentError }] = await Promise.all([
    supabase.from("profiles").select("full_name, phone, avatar_path").eq("id", user.id).maybeSingle(),
    supabase.from("students").select("level, department, programme, is_carryover, verification_status").eq("user_id", user.id).maybeSingle(),
  ]);
  if (profileError || studentError || !profile || !student) {
    throw new Error("Your student profile could not be loaded.");
  }

  const locked = student.verification_status === "pending_verification" || student.verification_status === "verified";
  let photoUrl: string | null = null;
  let photoError = false;
  if (profile.avatar_path) {
    const { data, error } = await supabase.storage.from("student-photos").createSignedUrl(profile.avatar_path, 60 * 60);
    if (!error) photoUrl = data.signedUrl;
    else photoError = true;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">My profile</h1>
          <p className="mt-1 text-sm text-muted">Manage your contact details, photo, and academic information.</p>
        </div>
        <StatusBadge status={student.verification_status as VerificationStatus} />
      </div>

      <Card>
        <ActionForm
          action={saveStudentProfile}
          submitLabel="Save profile"
          pendingLabel="Saving profile..."
          encType="multipart/form-data"
          className="space-y-5"
        >
          <section aria-labelledby="personal-details" className="space-y-4">
            <h2 id="personal-details" className="text-lg font-semibold">Personal details</h2>
            <Field label="Full name" id="full_name" autoComplete="name" defaultValue={profile.full_name ?? ""} disabled={locked} required />
            {locked ? <input type="hidden" name="full_name" value={profile.full_name ?? ""} /> : null}
            <Field label="Phone number" id="phone" type="tel" autoComplete="tel" defaultValue={profile.phone ?? ""} />
            <div className="space-y-2">
              <label htmlFor="photo" className="block text-sm font-semibold">Profile photo</label>
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt={`${profile.full_name ?? "Your"} profile photo`} className="size-24 rounded-full border border-border object-cover" />
              ) : (
                <p className="text-sm text-muted">{photoError ? "Your photo could not be loaded. Try uploading it again or contact support." : "No profile photo uploaded."}</p>
              )}
              <input
                id="photo"
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="block min-h-11 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm file:mr-3 file:rounded-control file:border-0 file:bg-accent file:px-3 file:py-1.5 file:font-semibold file:text-accent-foreground"
              />
              <p className="text-sm text-muted">JPEG, PNG, or WebP; maximum 5 MB.</p>
              {profile.avatar_path ? (
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" name="clear_photo" value="yes" className="size-4 accent-accent" />
                  Remove my current photo
                </label>
              ) : null}
            </div>
          </section>

          <section aria-labelledby="academic-details" className="space-y-4 border-t border-border pt-5">
            <div>
              <h2 id="academic-details" className="text-lg font-semibold">Academic details</h2>
              {locked ? (
                <p className="mt-1 text-sm text-muted">These details are locked while your verification is pending or complete.</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="level" className="block text-sm font-semibold">Level</label>
              <select id="level" name={locked ? undefined : "level"} defaultValue={student.level?.toString() ?? ""} disabled={locked} className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base disabled:opacity-60">
                <option value="">Not set</option>
                {[100, 200, 300, 400, 500, 600].map((level) => <option key={level} value={level}>{level}-level</option>)}
              </select>
              {locked ? <input type="hidden" name="level" value={student.level?.toString() ?? ""} /> : null}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="student_type" className="block text-sm font-semibold">Student type</label>
              <select id="student_type" name={locked ? undefined : "student_type"} defaultValue={student.is_carryover ? "carryover" : "regular"} disabled={locked} className="min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base disabled:opacity-60">
                <option value="regular">Regular student</option>
                <option value="carryover">Carryover student</option>
              </select>
              {locked ? <input type="hidden" name="student_type" value={student.is_carryover ? "carryover" : "regular"} /> : null}
            </div>
            <Field label="Department" id="department" name={locked ? undefined : "department"} defaultValue={student.department ?? ""} disabled={locked} />
            {locked ? <input type="hidden" name="department" value={student.department ?? ""} /> : null}
            <Field label="Programme" id="programme" name={locked ? undefined : "programme"} defaultValue={student.programme ?? ""} disabled={locked} />
            {locked ? <input type="hidden" name="programme" value={student.programme ?? ""} /> : null}
          </section>
        </ActionForm>
      </Card>
    </div>
  );
}
