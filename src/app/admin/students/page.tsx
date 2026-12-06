import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { hasPermission, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { FeedbackAlert } from "@/components/ui/alert";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";
import { ActionForm } from "@/components/action-form";
import { buttonClass } from "@/components/ui/button";
import { setAccountActive } from "../users/actions";
import { StudentIdModal } from "./student-id-modal";

export const metadata: Metadata = { title: "Students" };

const PAGE = 20;
const STATUSES = ["registered", "pending_verification", "verified", "rejected"] as const;

type Row = {
  user_id: string;
  matric_no: string | null;
  level: number | null;
  is_carryover: boolean;
  verification_status: VerificationStatus;
  full_name: string | null;
  email: string;
  is_active: boolean;
  total_count: number;
};

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string; student?: string }>;
}) {
  await requirePermission("records.view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = STATUSES.find((s) => s === sp.status);
  // Strip characters that have meaning in PostgREST filter syntax.
  const q = (sp.q ?? "").replace(/[^\w@.\- /]/g, "").trim().slice(0, 60);
  const selectedStudentId = sp.student && z.uuid().safeParse(sp.student).success ? sp.student : null;

  const supabase = await createClient();
  const [{ data, error }, canManageAccounts] = await Promise.all([
    supabase.rpc("list_admin_students", {
      p_query: q || null,
      p_status: status ?? null,
      p_limit: PAGE,
      p_offset: (page - 1) * PAGE,
    }),
    hasPermission("records.write"),
  ]);
  const rows = (data ?? []) as Row[];
  const count = rows[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (p: number) => `/admin/students?${new URLSearchParams({ ...(q && { q }), ...(status && { status }), page: String(p) })}`;
  const selectedStudentHref = (id: string) => `${href(page)}&student=${encodeURIComponent(id)}`;

  const listedStudent = rows.find((row) => row.user_id === selectedStudentId);
  let idCardStudent: {
    userId: string;
    fullName: string;
    matricNo: string | null;
    level: number | null;
    isCarryover: boolean;
    department: string | null;
    programme: string | null;
    verificationStatus: VerificationStatus;
    photoUrl: string | null;
  } | null = null;
  const idCardError = Boolean(selectedStudentId && !listedStudent);
  let idCardWarning = false;

  if (selectedStudentId && listedStudent) {
    const [studentResult, profileResult] = await Promise.all([
      supabase
        .from("students")
        .select("department, programme")
        .eq("user_id", selectedStudentId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("avatar_path")
        .eq("id", selectedStudentId)
        .maybeSingle(),
    ]);

    idCardWarning = Boolean(studentResult.error || profileResult.error);
    let photoUrl: string | null = null;
    if (profileResult.data?.avatar_path) {
      const { data: photo, error: photoError } = await supabase.storage
        .from("student-photos")
        .createSignedUrl(profileResult.data.avatar_path, 60 * 60);
      photoUrl = photo?.signedUrl ?? null;
      idCardWarning = idCardWarning || Boolean(photoError);
    }

    idCardStudent = {
      userId: listedStudent.user_id,
      fullName: listedStudent.full_name ?? listedStudent.email,
      matricNo: listedStudent.matric_no,
      level: listedStudent.level,
      isCarryover: listedStudent.is_carryover,
      department: studentResult.data?.department ?? null,
      programme: studentResult.data?.programme ?? null,
      verificationStatus: listedStudent.verification_status,
      photoUrl,
    };
  }

  return (
    <div className="space-y-6">
      {selectedStudentId ? (
        <StudentIdModal closeHref={href(page)} student={idCardStudent} error={idCardError} warning={idCardWarning} />
      ) : null}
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

      {error ? (
        <FeedbackAlert heading="Student records could not be loaded">
          Refresh the page or contact an administrator if this continues.
        </FeedbackAlert>
      ) : null}

      <p className="text-sm text-muted" aria-live="polite">{count ?? 0} students</p>

      {error ? null : rows.length === 0 ? (
        <Card><p className="font-semibold">No students match.</p><p className="mt-1 text-muted">Change the search or status filter.</p></Card>
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="sticky top-0 bg-background">
              <tr className="border-b border-border">
                <th scope="col" className="px-4 py-3 font-semibold">Name</th>
                <th scope="col" className="px-4 py-3 font-semibold">Matric number</th>
                <th scope="col" className="px-4 py-3 font-semibold">Type</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">Account access</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                return (
                  <tr key={r.user_id} className="border-b border-border last:border-0 hover:bg-background">
                    <td className="px-4 py-3">
                      <Link
                        href={selectedStudentHref(r.user_id)}
                        scroll={false}
                        aria-haspopup="dialog"
                        className="font-semibold text-accent underline underline-offset-4"
                      >
                        {r.full_name ?? r.email}
                      </Link>
                      <div className="break-all text-muted">{r.email}</div>
                    </td>
                    <td className="px-4 py-3 break-all">{r.matric_no ?? "None"}</td>
                    <td className="px-4 py-3">{r.is_carryover ? "Carryover" : r.level ? `${r.level}-level` : "Not set"}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.verification_status} /></td>
                    <td className="px-4 py-3">
                      <p className={`font-semibold ${r.is_active ? "text-success" : "text-danger"}`}>
                        {r.is_active ? "Active" : "Deactivated"}
                      </p>
                      {canManageAccounts ? (
                        <ActionForm
                          action={setAccountActive}
                          submitLabel={r.is_active ? "Deactivate" : "Reactivate"}
                          pendingLabel={r.is_active ? "Deactivating..." : "Reactivating..."}
                          variant={r.is_active ? "danger" : "secondary"}
                          className="mt-2"
                          confirmation={r.is_active ? {
                            title: `Deactivate ${r.full_name ?? r.email}?`,
                            description: "This blocks sign-in but retains the student's academic and payment history. You can reactivate the account later.",
                            confirmLabel: "Deactivate account",
                          } : undefined}
                        >
                          <input type="hidden" name="id" value={r.user_id} />
                          <input type="hidden" name="active" value={r.is_active ? "false" : "true"} />
                        </ActionForm>
                      ) : null}
                    </td>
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
