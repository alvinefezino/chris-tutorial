import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { formatNaira, priceBreakdown } from "@/lib/money";
import { formatLagos } from "@/lib/dates";
import { nowIso } from "@/lib/time";
import { one } from "@/lib/utils";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: pk }, { data: regs }, { data: subs }] = await Promise.all([
    supabase.from("packages").select("id, name, description, price_kobo, pricing, discount_percent, duration_days, package_subjects(subject_id, subjects(name))").eq("id", id).eq("is_available", true).maybeSingle(),
    supabase.from("subject_registrations").select("subject_id").eq("student_id", user.id).eq("status", "approved"),
    supabase.from("subscriptions").select("subject_id, ends_at").eq("student_id", user.id),
  ]);
  if (!pk) notFound();

  const registered = new Set((regs ?? []).map((r) => r.subject_id));
  const nowMs = new Date(nowIso()).getTime();
  const endBySubject = new Map<string, number>();
  for (const s of subs ?? []) endBySubject.set(s.subject_id, Math.max(endBySubject.get(s.subject_id) ?? 0, new Date(s.ends_at).getTime()));

  const subjects = ((pk.package_subjects ?? []) as { subject_id: string; subjects: { name: string } | { name: string }[] | null }[]).map((s) => {
    const current = endBySubject.get(s.subject_id);
    const from = Math.max(nowMs, current ?? 0);
    return {
      id: s.subject_id,
      name: one(s.subjects)?.name ?? "Subject",
      registered: registered.has(s.subject_id),
      currentEnd: current && current > nowMs ? formatLagos(new Date(current).toISOString()) : null,
      newEnd: formatLagos(new Date(from + pk.duration_days * 86400000).toISOString()),
    };
  });
  const perSubject = pk.pricing === "per_subject";
  const fixedOk = subjects.every((s) => s.registered);
  const initial = priceBreakdown({ priceKobo: pk.price_kobo, perSubject, count: perSubject ? 1 : subjects.length, discountPercent: pk.discount_percent });

  return (
    <div className="max-w-xl space-y-6">
      <Link href="/dashboard/finance" className="text-sm font-semibold text-accent underline underline-offset-4">Back to Finance Centre</Link>
      <h1 className="text-2xl font-bold">Checkout</h1>
      <Card className="space-y-2">
        <p className="text-lg font-semibold">{pk.name}</p>
        {pk.description ? <p className="text-muted">{pk.description}</p> : null}
        <p className="text-sm text-muted">Duration: {pk.duration_days} days from payment, added after any current subscription ends.</p>
      </Card>

      <CheckoutForm
        packageId={pk.id}
        perSubject={perSubject}
        priceKobo={pk.price_kobo}
        discountPercent={pk.discount_percent}
        subjects={subjects}
        fixedBlocked={!perSubject && !fixedOk}
        initialTotal={formatNaira(initial.total)}
      />
    </div>
  );
}
