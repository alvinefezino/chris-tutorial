import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { deleteTeamMember, saveTeamMember } from "./actions";

export const metadata: Metadata = { title: "Chris Tutorial Team" };

function MemberFields({ member }: { member?: { id: string; name: string; role_title: string | null; bio: string | null; photo_url: string | null; sort_order: number; published: boolean } }) {
  return (
    <>
      {member ? <input type="hidden" name="id" value={member.id} /> : null}
      <Field label="Name" id={member ? `team-name-${member.id}` : "team-name"} name="name" defaultValue={member?.name ?? ""} required />
      <Field label="Role or title" id={member ? `team-role-${member.id}` : "team-role"} name="role_title" defaultValue={member?.role_title ?? ""} />
      <Field label="Photo URL (optional)" id={member ? `team-photo-${member.id}` : "team-photo"} name="photo_url" defaultValue={member?.photo_url ?? ""} placeholder="https://..." />
      <Field label="Display order" id={member ? `team-order-${member.id}` : "team-order"} name="sort_order" type="number" min="0" max="9999" defaultValue={member?.sort_order ?? 0} required />
      <div className="space-y-1.5">
        <label htmlFor={member ? `team-bio-${member.id}` : "team-bio"} className="block text-sm font-semibold">Biography</label>
        <textarea id={member ? `team-bio-${member.id}` : "team-bio"} name="bio" rows={5} maxLength={800} defaultValue={member?.bio ?? ""} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={member ? `team-published-${member.id}` : "team-published"} className="block text-sm font-semibold">Visibility</label>
        <select id={member ? `team-published-${member.id}` : "team-published"} name="published" defaultValue={member?.published ? "yes" : "no"} className="min-h-11 w-full rounded-control border border-border bg-surface px-3">
          <option value="yes">Published</option>
          <option value="no">Hidden</option>
        </select>
      </div>
    </>
  );
}

export default async function AdminTeamPage() {
  await requirePermission("tutors.manage");
  const supabase = await createClient();
  const { data: members } = await supabase
    .from("team_members")
    .select("id, name, role_title, bio, photo_url, sort_order, published")
    .order("sort_order")
    .order("name");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Chris Tutorial Team</h1>
        <p className="mt-1 text-muted">Create and edit the people shown on the public team page.</p>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-semibold">Add team member</h2>
        <ActionForm action={saveTeamMember} submitLabel="Add team member">
          <MemberFields />
        </ActionForm>
      </Card>

      <ul className="space-y-4">
        {(members ?? []).map((member) => (
          <li key={member.id}>
            <Card>
              <details>
                <summary className="cursor-pointer text-sm font-semibold">
                  {member.name} <span className="font-normal text-muted">— {member.published ? "Published" : "Hidden"}</span>
                </summary>
                <div className="mt-4 space-y-4">
                  <ActionForm action={saveTeamMember} submitLabel="Save changes">
                    <MemberFields member={member} />
                  </ActionForm>
                  <ActionForm action={deleteTeamMember} submitLabel="Delete team member" variant="danger" pendingLabel="Deleting...">
                    <input type="hidden" name="id" value={member.id} />
                  </ActionForm>
                </div>
              </details>
            </Card>
          </li>
        ))}
      </ul>

      {(members ?? []).length === 0 ? <Card><p className="font-semibold">No team members yet.</p></Card> : null}
    </div>
  );
}
