import { AppShell, type NavItem } from "./app-shell";
import { getRoles, getUser, hasPermission, isStaff } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";

export async function PortalShell({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const roles = await getRoles();
  const [canVerify, canRecords, canApprove, canSubjects, canTutors, canBilling, canRefunds, canAdminActions, canExams, canPublishResults] = await Promise.all([
    hasPermission("verification.review"),
    hasPermission("records.view"),
    hasPermission("registrations.approve"),
    hasPermission("subjects.manage"),
    hasPermission("tutors.manage"),
    hasPermission("billing.manage"),
    hasPermission("refunds.process"),
    hasPermission("admin.actions"),
    hasPermission("exams.manage"),
    hasPermission("results.publish"),
  ]);

  const items: NavItem[] = [{ href: "/dashboard", label: "Overview", icon: "overview" }];
  if (roles.includes("student")) {
    items.push({ href: "/dashboard/subjects", label: "Subjects", icon: "subjects" });
    items.push({ href: "/dashboard/sessions", label: "Sessions", icon: "sessions" });
    items.push({ href: "/dashboard/finance", label: "Finance", icon: "finance" });
    items.push({ href: "/dashboard/attendance", label: "Attendance", icon: "attendance" });
    items.push({ href: "/dashboard/exams", label: "Exam Terminal", icon: "exams" });
    items.push({ href: "/dashboard/results", label: "Results", icon: "results" });
    items.push({ href: "/dashboard/profile", label: "My profile", icon: "profile" });
    items.push({ href: "/dashboard/id", label: "ID card", icon: "id" });
    items.push({ href: "/dashboard/verification", label: "Verification", icon: "verification" });
  }
  if (roles.includes("tutor") || roles.includes("super_admin")) {
    items.push({ href: "/tutor", label: "Tutor", icon: "tutor" });
  }
  if (isStaff(roles)) {
    if (canExams) items.push({ href: "/admin/exams", label: "Exams", icon: "exams" });
    if (canPublishResults) items.push({ href: "/admin/results", label: "Results", icon: "results" });
    if (canAdminActions) {
      items.push({ href: "/admin/website", label: "Website content", icon: "website" });
      items.push({ href: "/admin/bank-transfer", label: "Bank details", icon: "finance" });
    }
    if (canRecords) items.push({ href: "/admin/students", label: "Students", icon: "students" });
    if (canVerify) items.push({ href: "/admin/verification", label: "Verification queue", icon: "verification" });
    if (canApprove) items.push({ href: "/admin/registrations", label: "Approvals", icon: "approvals" });
    if (canTutors) {
      items.push({ href: "/admin/tutors", label: "Tutors", icon: "tutors" });
      items.push({ href: "/admin/team", label: "Team profiles", icon: "team" });
      items.push({ href: "/admin/sessions", label: "Sessions", icon: "admin-sessions" });
    }
    if (canBilling) {
      items.push({ href: "/admin/packages", label: "Packages", icon: "packages" });
      items.push({ href: "/admin/payments", label: "Payments", icon: "payments" });
    }
    if (canRefunds) items.push({ href: "/admin/refunds", label: "Refunds", icon: "refunds" });
    if (canSubjects) {
      items.push({ href: "/admin/subjects", label: "Manage subjects", icon: "manage-subjects" });
      items.push({ href: "/admin/windows", label: "Windows", icon: "windows" });
    }
  }

  return (
    <AppShell items={items} userLabel={user?.email ?? ""} signOutAction={signOut}>
      {children}
    </AppShell>
  );
}
