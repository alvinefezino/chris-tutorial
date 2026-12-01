"use server";

import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";

export type IdQrState = { error?: string; qr?: string; minutes?: number } | undefined;

/** Issues a fresh short-lived token and returns a QR image. The QR holds only an opaque token URL. */
export async function generateIdQr(_: IdQrState): Promise<IdQrState> {
  void _;
  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("issue_id_token");
  if (error || typeof token !== "string") {
    return { error: error?.message.includes("not verified") ? "Only verified students have a digital ID." : "The QR code could not be created." };
  }
  const { data: setting } = await supabase.from("settings").select("value").eq("key", "id.token_minutes").maybeSingle();
  const minutes = Number(setting?.value ?? 30);
  const qr = await QRCode.toDataURL(`${env.NEXT_PUBLIC_SITE_URL}/admin/verify/${token}`, { margin: 1, width: 280, errorCorrectionLevel: "M" });
  return { qr, minutes };
}
