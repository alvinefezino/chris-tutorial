import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { assignSubject, assignSubjectToTutors, inviteTutor, makeTutor, moveTutorOrder, removeTutor, saveTutorProfileAsAdmin, setTutorPublished, unassignSubject } from "./actions";
import { setAccountActive } from "../users/actions";

export const metadata: Metadata = { title: "Tutors" };

type Tutor = {
  user_id: string; full_name: string | null; email: string; subject_ids: string[];
  display_name: string | null; headline: string | null; bio: string | null; photo_path: string | null; published: boolean; is_active: boolean;
};

export default async function TutorsPage() {
  await requirePermission("tutors.manage");
  const supabase = await createClient();
  const [{ data: tutors }, { data: subjects }] = await Promise.all([
    supabase.rpc("list_tutors"),
    supabase.from("subjects").select("id, name").order("name"),
  ]);
  const tutorRows = (tutors ?? []) as Tutor[];
  const tutorPhotos = await Promise.all(tutorRows.map(async (tutor) => {
    if (!tutor.photo_path) return [tutor.user_id, null] as const;
    const { data, error } = await supabase.storage.from("tutor-photos").createSignedUrl(tutor.photo_path, 60 * 60);
    if (error) throw new Error("A tutor profile photo could not be loaded.");
    return [tutor.user_id, data.signedUrl] as const;
  }));
  const photoUrlByTutor = new Map(tutorPhotos);
  const subjectName = new Map((subjects ?? []).map((s) => [s.id, s.name]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Tutors</h1>
        <p className="mt-1 max-w-prose text-muted">
          Invite a new tutor by email, or grant the tutor role to someone who already registered. Accounts with student
          registrations cannot be converted. Use the move buttons to arrange the public tutor directory.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Invite a new tutor</h2>
            <p className="mt-1 text-sm text-muted">We’ll email them a secure link to set their password.</p>
          </div>
          <ActionForm action={inviteTutor} submitLabel="Send tutor invitation" pendingLabel="Sending invitation...">
            <Field label="Tutor name" id="invite-name" name="name" autoComplete="name" required />
            <Field label="Tutor email" id="invite-email" name="email" type="email" autoComplete="email" required />
          </ActionForm>
        </Card>
        <Card className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Add an existing account</h2>
            <p className="mt-1 text-sm text-muted">Promote a registered account that has no student activity.</p>
          </div>
          <ActionForm action={makeTutor} submitLabel="Grant tutor role" pendingLabel="Granting...">
            <Field label="Tutor email" id="existing-tutor-email" name="email" type="email" autoComplete="off" required />
          </ActionForm>
        </Card>
        <Card className="space-y-3 md:col-span-2">
          <div>
            <h2 className="text-lg font-semibold">Assign a course to multiple tutors</h2>
            <p className="mt-1 text-sm text-muted">A course can be assigned to more than one tutor. Existing assignments are kept.</p>
          </div>
          {tutorRows.length === 0 ? (
            <p className="text-sm text-muted">Add or invite a tutor before assigning courses.</p>
          ) : (
            <ActionForm action={assignSubjectToTutors} submitLabel="Assign course" pendingLabel="Assigning..." variant="secondary">
              <div className="space-y-1.5">
                <label htmlFor="bulk-subject" className="block text-sm font-semibold">Course</label>
                <select id="bulk-subject" name="subject" required className="min-h-11 w-full max-w-md rounded-control border border-border bg-surface px-3 text-base">
                  {(subjects ?? []).map((subject) => (
                    <option key={subject.id} value={subject.id}>{subject.name}</option>
                  ))}
                </select>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold">Select tutors</legend>
                <p className="text-sm text-muted">Choose everyone who should teach this course.</p>
                <ul className="grid max-h-60 gap-1 overflow-y-auto rounded-control border border-border p-2 sm:grid-cols-2">
                  {tutorRows.map((tutor) => (
                    <li key={tutor.user_id}>
                      <label htmlFor={`bulk-tutor-${tutor.user_id}`} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-2 hover:bg-background">
                        <input
                          id={`bulk-tutor-${tutor.user_id}`}
                          type="checkbox"
                          name="tutors"
                          value={tutor.user_id}
                          className="size-4 shrink-0 accent-accent"
                        />
                        <span className="min-w-0 break-words">
                          {tutor.full_name ?? tutor.email}
                          {!tutor.is_active ? <span className="ml-2 text-xs text-muted">(inactive)</span> : null}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            </ActionForm>
          )}
        </Card>
      </div>

      <ul className="space-y-4">
        {tutorRows.map((t, index) => (
          <li key={t.user_id}>
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold">Directory position {index + 1}</p>
                <div className="flex flex-wrap gap-2">
                  {index > 0 ? (
                    <ActionForm action={moveTutorOrder} submitLabel="Move up" pendingLabel="Moving..." variant="secondary" className="space-y-0">
                      <input type="hidden" name="tutor" value={t.user_id} />
                      <input type="hidden" name="direction" value="up" />
                    </ActionForm>
                  ) : null}
                  {index < tutorRows.length - 1 ? (
                    <ActionForm action={moveTutorOrder} submitLabel="Move down" pendingLabel="Moving..." variant="secondary" className="space-y-0">
                      <input type="hidden" name="tutor" value={t.user_id} />
                      <input type="hidden" name="direction" value="down" />
                    </ActionForm>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold break-words">{t.full_name ?? t.email}</p>
                  <p className="text-sm text-muted break-all">{t.email}</p>
                  <p className={`mt-1 text-xs font-semibold ${t.is_active ? "text-success" : "text-danger"}`}>
                    Account {t.is_active ? "active" : "deactivated"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionForm
                    action={setAccountActive}
                    submitLabel={t.is_active ? "Deactivate account" : "Reactivate account"}
                    pendingLabel={t.is_active ? "Deactivating..." : "Reactivating..."}
                    variant={t.is_active ? "danger" : "secondary"}
                    confirmation={t.is_active ? {
                      title: "Deactivate this tutor account?",
                      description: "The tutor will no longer be able to sign in or access tutor features. Their profile, sessions, and payment history will be retained, and you can reactivate the account later.",
                      confirmLabel: "Deactivate account",
                    } : undefined}
                  >
                    <input type="hidden" name="id" value={t.user_id} />
                    <input type="hidden" name="active" value={t.is_active ? "false" : "true"} />
                  </ActionForm>
                  <ActionForm action={removeTutor} submitLabel="Remove tutor role" variant="danger" pendingLabel="Removing...">
                    <input type="hidden" name="id" value={t.user_id} />
                  </ActionForm>
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">Assigned subjects</p>
                {t.subject_ids.length === 0 ? (
                  <p className="text-sm text-muted">None yet. A tutor can only propose sessions for assigned subjects.</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {t.subject_ids.map((sid) => (
                      <li key={sid}>
                        <ActionForm action={unassignSubject} submitLabel={`${subjectName.get(sid) ?? "Subject"}, remove`} variant="secondary">
                          <input type="hidden" name="tutor" value={t.user_id} />
                          <input type="hidden" name="subject" value={sid} />
                        </ActionForm>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <details className="space-y-2 rounded-control border border-border p-3">
                <summary className="cursor-pointer text-sm font-semibold">
                  Public profile: {t.published ? "visible" : t.display_name ? "waiting for approval" : "not written"}
                </summary>
                {t.photo_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoUrlByTutor.get(t.user_id) ?? ""}
                    alt={`${t.display_name ?? t.full_name ?? "Tutor"} profile`}
                    className="size-24 rounded-full object-cover"
                  />
                ) : null}
                <ActionForm action={saveTutorProfileAsAdmin} submitLabel={t.published ? "Save and keep visible" : "Save and publish"} pendingLabel="Saving..." encType="multipart/form-data">
                  <input type="hidden" name="id" value={t.user_id} />
                  <input type="hidden" name="publish" value="yes" />
                  <div className="space-y-1.5">
                    <label htmlFor={`tutor-name-${t.user_id}`} className="block text-sm font-semibold">Name shown publicly</label>
                    <input id={`tutor-name-${t.user_id}`} name="name" defaultValue={t.display_name ?? ""} required className="min-h-11 w-full rounded-control border border-border bg-surface px-3" />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor={`tutor-headline-${t.user_id}`} className="block text-sm font-semibold">Headline</label>
                    <input id={`tutor-headline-${t.user_id}`} name="headline" defaultValue={t.headline ?? ""} className="min-h-11 w-full rounded-control border border-border bg-surface px-3" />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor={`tutor-bio-${t.user_id}`} className="block text-sm font-semibold">Biography</label>
                    <textarea id={`tutor-bio-${t.user_id}`} name="bio" rows={5} maxLength={800} defaultValue={t.bio ?? ""} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
                  </div>
                  {t.photo_path ? (
                    <p className="text-sm text-muted">A profile photo is currently saved. Upload another image to replace it.</p>
                  ) : null}
                  <div className="space-y-1.5">
                    <label htmlFor={`tutor-photo-${t.user_id}`} className="block text-sm font-semibold">Tutor photo</label>
                    <input
                      id={`tutor-photo-${t.user_id}`}
                      name="photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="min-h-11 w-full rounded-control border border-border bg-surface px-3 py-2 text-base file:mr-3 file:rounded-control file:border-0 file:bg-background file:px-3 file:py-1"
                      aria-describedby={`tutor-photo-hint-${t.user_id}`}
                    />
                    <p id={`tutor-photo-hint-${t.user_id}`} className="text-sm text-muted">JPEG, PNG, or WebP; maximum 5 MB.</p>
                  </div>
                </ActionForm>
                {t.published ? (
                  <ActionForm action={setTutorPublished} submitLabel="Hide from public page" variant="secondary" pendingLabel="Saving...">
                    <input type="hidden" name="id" value={t.user_id} />
                    <input type="hidden" name="publish" value="no" />
                  </ActionForm>
                ) : null}
              </details>

              <ActionForm action={assignSubject} submitLabel="Assign subject" variant="secondary" pendingLabel="Assigning...">
                <input type="hidden" name="tutor" value={t.user_id} />
                <div className="space-y-1.5">
                  <label htmlFor={`subj-${t.user_id}`} className="block text-sm font-semibold">Subject</label>
                  <select id={`subj-${t.user_id}`} name="subject" required className="min-h-11 w-full max-w-xs rounded-control border border-border bg-surface px-3 text-base">
                    {(subjects ?? []).filter((s) => !t.subject_ids.includes(s.id)).map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </ActionForm>
            </Card>
          </li>
        ))}
      </ul>
      {tutorRows.length === 0 ? (
        <Card><p className="font-semibold">No tutors yet.</p></Card>
      ) : null}
    </div>
  );
}
