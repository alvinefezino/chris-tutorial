import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = { title: "Students" };

const PAGE = 20;
const STATUSES = ["registered", "pending_verification", "verified", "rejected"] as const;

type Row = {
  user_id: string;
  matric_no: string | null;
  level: number | null;
  is_carryover: boolean;
  verification_status: VerificationStatus;
  profiles: { full_name: string | null; email: string } | { full_name: string | null; email: string }[] | null;
};

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  await requirePermission("records.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = STATUSES.find((s) => s === sp.status);
  // Strip characters that have meaning in PostgREST filter syntax.
  const q = (sp.q ?? "").replace(/[^\w@.\- /]/g, "").trim().slice(0, 60);

  const supabase = await createClient();
  let query = supabase
    .from("students")
    .select("user_id, matric_no, level, is_carryover, verification_status, profiles!inner(full_name, email)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status) query = query.eq("verification_status", status);
  if (q) query = query.or(`matric_no.ilike.%${q}%`).or(`full_name.ilike.%${q}%,email.ilike.%${q}%`, { referencedTable: "profiles" });

  const { data, count } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (p: number) => `/admin/students?${new URLSearchParams({ ...(q && { q }), ...(status && { status }), page: String(p) })}`;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Students</h1>

      <form className="flex flex-wrap items-end gap-3" role="search">
        <div className="space-y-1.5">
          <label htmlFor="q" className="block text-sm font-semibold">Search</label>
          <input id="q" name="q" defaultValue={q} placeholder="Name, email or matric number"
            className="min-h-11 w-72 max-w-full rounded-control border border-border bg-surface px-3 text-base" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="status" className="block text-sm font-semibold">Status</label>
          <select id="status" name="status" defaultValue={status ?? ""}
            className="min-h-11 rounded-control border border-border bg-surface px-3 text-base">
            <option value="">All</option>
            <option value="registered">Not submitted</option>
            <option value="pending_verification">Pending review</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <button type="submit" className={buttonClass("primary")}>Search</button>
      </form>

      <p className="text-sm text-muted" aria-live="polite">{count ?? 0} students</p>

      {rows.length === 0 ? (
        <Card><p className="font-semibold">No students match.</p><p className="mt-1 text-muted">Change the search or status filter.</p></Card>
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="sticky top-0 bg-background">
              <tr className="border-b border-border">
                <th scope="col" className="px-4 py-3 font-semibold">Name</th>
                <th scope="col" className="px-4 py-3 font-semibold">Matric number</th>
                <th scope="col" className="px-4 py-3 font-semibold">Type</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
                return (
                  <tr key={r.user_id} className="border-b border-border last:border-0 hover:bg-background">
                    <td className="px-4 py-3">
                      <Link href={`/admin/students/${r.user_id}`} className="font-semibold text-accent underline underline-offset-4">
                        {p?.full_name ?? p?.email}
                      </Link>
                      <div className="break-all text-muted">{p?.email}</div>
                    </td>
                    <td className="px-4 py-3 break-all">{r.matric_no ?? "None"}</td>
                    <td className="px-4 py-3">{r.is_carryover ? "Carryover" : r.level ? `${r.level}-level` : "Not set"}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.verification_status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <nav aria-label="Pagination" className="flex items-center gap-3">
        {page > 1 ? <Link href={href(page - 1)} className={buttonClass("secondary")}>Previous</Link> : null}
        <span className="text-sm text-muted">Page {page} of {pages}</span>
        {page < pages ? <Link href={href(page + 1)} className={buttonClass("secondary")}>Next</Link> : null}
      </nav>
    </div>
  );
}
