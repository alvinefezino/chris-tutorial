import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";
import { buttonClass } from "@/components/ui/button";
import { IdQr } from "./id-qr";

export const metadata: Metadata = { title: "Digital ID" };

export default async function IdPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: s }] = await Promise.all([
    supabase.from("profiles").select("full_name, avatar_path").eq("id", user.id).maybeSingle(),
    supabase.from("students").select("matric_no, level, is_carryover, department, programme, verification_status").eq("user_id", user.id).maybeSingle(),
  ]);

  if (s?.verification_status !== "verified") {
    return (
      <div className="max-w-xl space-y-4">
        <h1 className="text-2xl font-bold">Digital ID</h1>
        <Card>
          <p className="font-semibold">Your ID card is available after verification.</p>
          <Link href="/dashboard/verification" className={buttonClass("primary", "md", "mt-4")}>Go to verification</Link>
        </Card>
      </div>
    );
  }

  let photoUrl: string | null = null;
  if (profile?.avatar_path) {
    const { data } = await supabase.storage.from("student-photos").createSignedUrl(profile.avatar_path, 60 * 60);
    photoUrl = data?.signedUrl ?? null;
  }

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">Digital ID</h1>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-4">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="size-20 rounded-full border border-border object-cover" />
            ) : null}
            <div>
            <p className="text-sm text-muted">Chris Tutorial student</p>
            <p className="text-xl font-bold break-words">{profile?.full_name}</p>
            </div>
          </div>
          <StatusBadge status={s.verification_status as VerificationStatus} />
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-sm text-muted">Matriculation number</dt><dd className="font-semibold break-all">{s.matric_no}</dd></div>
          <div><dt className="text-sm text-muted">Type</dt><dd className="font-semibold">{s.is_carryover ? "Carryover" : `${s.level}-level`}</dd></div>
          <div><dt className="text-sm text-muted">Department</dt><dd className="font-semibold">{s.department}</dd></div>
          <div><dt className="text-sm text-muted">Programme</dt><dd className="font-semibold">{s.programme}</dd></div>
        </dl>
        <Link href="/dashboard/profile" className="text-sm font-semibold text-accent underline underline-offset-4">Update profile photo</Link>
      </Card>
      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Verification QR code</h2>
        <p className="text-sm text-muted">Staff scan this to confirm you are a verified student. It contains a short-lived code, not your personal details.</p>
        <IdQr />
      </Card>
    </div>
  );
}
