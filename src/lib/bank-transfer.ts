import "server-only";
import type { createClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

export async function getBankTransferDetails(supabase: SupabaseClient) {
  const { data, error } = await supabase
    .from("settings")
    .select("key, value")
    .in("key", [
      "bank_transfer.bank_name",
      "bank_transfer.account_name",
      "bank_transfer.account_number",
    ]);
  if (error) throw new Error("Could not load bank transfer details.");

  const values = new Map((data ?? []).map((setting) => [
    setting.key,
    typeof setting.value === "string" ? setting.value : "",
  ]));
  const details = {
    bankName: values.get("bank_transfer.bank_name") ?? "",
    accountName: values.get("bank_transfer.account_name") ?? "",
    accountNumber: values.get("bank_transfer.account_number") ?? "",
  };

  return {
    ...details,
    configured: Object.values(details).every((value) => value.trim().length > 0),
  };
}
