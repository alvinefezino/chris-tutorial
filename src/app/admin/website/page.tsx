import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { ActionForm } from "@/components/action-form";
import { saveWebsiteContent } from "./actions";

export const metadata: Metadata = { title: "Website content" };

export default async function AdminWebsitePage() {
  await requirePermission("admin.actions");
  const supabase = await createClient();
  const { data } = await supabase.rpc("public_site_content");
  const content = (data ?? {}) as Record<string, unknown>;
  const getText = (key: string) => typeof content[key] === "string" ? content[key] as string : "";
  const getSteps = () => Array.isArray(content["public_site.how_steps"])
    ? (content["public_site.how_steps"] as string[]).join("\n")
    : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Main website content</h1>
        <p className="mt-1 text-muted">Edit the text shown on the public homepage at <a className="font-semibold text-accent underline" href="/" target="_blank">/</a>.</p>
      </div>

      <Card>
        <ActionForm action={saveWebsiteContent} submitLabel="Save website content" pendingLabel="Saving...">
          <Field label="Hero heading" id="hero_title" name="hero_title" defaultValue={getText("public_site.hero_title")} required />
          <div className="space-y-1.5">
            <label htmlFor="hero_description" className="block text-sm font-semibold">Hero description</label>
            <textarea id="hero_description" name="hero_description" rows={3} maxLength={500} defaultValue={getText("public_site.hero_description")} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
          </div>
          <Field label="About heading" id="about_title" name="about_title" defaultValue={getText("public_site.about_title") || "About Chris Tutorial"} />
          <div className="space-y-1.5">
            <label htmlFor="about_text" className="block text-sm font-semibold">About text</label>
            <textarea id="about_text" name="about_text" rows={5} maxLength={1000} defaultValue={getText("public_site.about_text")} required className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
          </div>
          <Field label="Getting-started heading" id="how_title" name="how_title" defaultValue={getText("public_site.how_title") || "How to get started"} />
          <div className="space-y-1.5">
            <label htmlFor="how_steps" className="block text-sm font-semibold">Getting-started steps</label>
            <textarea id="how_steps" name="how_steps" rows={5} defaultValue={getSteps()} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" aria-describedby="how-steps-hint" />
            <p id="how-steps-hint" className="text-sm text-muted">Enter one step per line.</p>
          </div>
          <Field label="Support email" id="support_email" name="support_email" type="email" defaultValue={getText("public_site.support_email")} />
          <Field label="Support phone" id="support_phone" name="support_phone" defaultValue={getText("public_site.support_phone")} />
          <div className="space-y-1.5">
            <label htmlFor="support_text" className="block text-sm font-semibold">Support description</label>
            <textarea id="support_text" name="support_text" rows={3} maxLength={500} defaultValue={getText("public_site.support_text")} className="w-full rounded-control border border-border bg-surface px-3 py-2 text-base" />
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
