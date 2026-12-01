import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui/field";
import { getUser } from "@/lib/auth";
import { setPassword } from "./actions";

export const metadata: Metadata = { title: "Set your password" };

export default async function SetPasswordPage() {
  const user = await getUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Set your password</h1>
        <p className="mt-1 text-muted">Choose a password to finish setting up your tutor account.</p>
      </div>
      <ActionForm action={setPassword} submitLabel="Save password" pendingLabel="Saving password...">
        <Field label="New password" id="password" type="password" autoComplete="new-password" hint="At least 10 characters." required />
        <Field label="Confirm password" id="confirmPassword" type="password" autoComplete="new-password" required />
      </ActionForm>
    </div>
  );
}
