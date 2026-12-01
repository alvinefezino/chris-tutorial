import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { FeedbackAlert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { saveProfile } from "./actions";

export const metadata: Metadata = { title: "My public profile" };

export default async function TutorProfilePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: p } = await supabase.from("tutor_profiles").select("display_name, headline, bio, published").eq("user_id", user.id).maybeSingle();

  return (
    <div className="max-w-xl space-y-6">
      <Link href="/tutor" className="text-sm font-semibold text-accent underline underline-offset-4">Back to tutor area</Link>
      <div>
        <h1 className="text-2xl font-bold">My public profile</h1>
        <p className="mt-1 text-muted">Shown on the Meet your tutors page once an administrator approves it. Editing a published profile takes it down until it is approved again.</p>
      </div>
      <Card className="space-y-4">
        <FeedbackAlert tone={p?.published ? "success" : "warning"} heading="Profile status">
          {p?.published ? "Status: visible on the public page." : p ? "Status: waiting for administrator approval." : "Status: not written yet."}
        </FeedbackAlert>
        <ActionForm action={saveProfile} submitLabel="Save profile">
          <Field label="Name shown to students" id="name" defaultValue={p?.display_name ?? ""} required />
          <Field label="Headline" id="headline" defaultValue={p?.headline ?? ""} hint="For example: Mathematics tutor. Up to 120 characters." />
          <div className="space-y-1.5">
            <label htmlFor="bio" className="block text-sm font-semibold">About you</label>
            <textarea
              id="bio"
              name="bio"
              rows={6}
              maxLength={800}
              defaultValue={p?.bio ?? ""}
              className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base"
              aria-describedby="bio-hint"
            />
            <p id="bio-hint" className="text-sm text-muted">Up to 800 characters. Do not include phone numbers or addresses. Your subjects are added automatically.</p>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
