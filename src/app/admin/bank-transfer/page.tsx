import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth";
import { getBankTransferDetails } from "@/lib/bank-transfer";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { saveBankTransferDetails } from "./actions";

export const metadata: Metadata = { title: "Bank transfer details" };

export default async function BankTransferSettingsPage() {
  await requirePermission("admin.actions");
  const supabase = await createClient();
  const details = await getBankTransferDetails(supabase);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Bank transfer details</h1>
        <p className="mt-1 text-muted">Students see these account details during checkout. They submit a transfer reference and a receipt image; staff must verify and confirm each payment.</p>
      </div>
      <Card>
        <ActionForm action={saveBankTransferDetails} submitLabel="Save bank details" pendingLabel="Saving...">
          <Field label="Bank name" id="bank_name" defaultValue={details.bankName} required maxLength={80} />
          <Field label="Account name" id="account_name" defaultValue={details.accountName} required maxLength={100} />
          <Field label="Account number" id="account_number" defaultValue={details.accountNumber} required inputMode="numeric" pattern="[0-9]{6,20}" />
        </ActionForm>
      </Card>
    </div>
  );
}
