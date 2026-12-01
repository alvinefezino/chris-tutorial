import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { renderReceipt } from "@/lib/receipt-pdf";
import { one } from "@/lib/utils";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  // Row-level security limits this to the owner and billing staff.
  const { data: r } = await supabase
    .from("receipts")
    .select("receipt_no, issued_at, payments(reference, student_id, package_name, subject_ids, base_kobo, discount_kobo, amount_kobo, paid_at, duration_days)")
    .eq("id", id)
    .maybeSingle();
  const p = one(r?.payments as Record<string, unknown> | Record<string, unknown>[] | null | undefined) as
    | { reference: string; student_id: string; package_name: string; subject_ids: string[]; base_kobo: number; discount_kobo: number; amount_kobo: number; paid_at: string | null; duration_days: number }
    | null;
  if (!r || !p) return new Response("Not found", { status: 404 });

  const [{ data: subjects }, { data: profile }, { data: student }] = await Promise.all([
    supabase.from("subjects").select("name").in("id", p.subject_ids),
    supabase.from("profiles").select("full_name").eq("id", p.student_id).maybeSingle(),
    supabase.from("students").select("matric_no").eq("user_id", p.student_id).maybeSingle(),
  ]);

  const bytes = await renderReceipt({
    receiptNo: r.receipt_no,
    issuedAt: r.issued_at,
    paidAt: p.paid_at,
    reference: p.reference,
    studentName: profile?.full_name ?? "Student",
    matricNo: student?.matric_no ?? null,
    packageName: p.package_name,
    subjects: (subjects ?? []).map((x) => x.name),
    durationDays: p.duration_days,
    baseKobo: p.base_kobo,
    discountKobo: p.discount_kobo,
    amountKobo: p.amount_kobo,
  });
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="receipt-${r.receipt_no}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
