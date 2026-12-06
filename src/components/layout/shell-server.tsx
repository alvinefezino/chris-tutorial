import { AppShell, type NavItem } from "./app-shell";
import { getRoles, getUser, hasPermission, isStaff } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";

export async function PortalShell({
  children,
  mode = "portal",
}: {
  children: React.ReactNode;
  mode?: "portal" | "admin";
}) {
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

  const items: NavItem[] = mode === "admin"
    ? [{ href: "/admin", label: "Dashboard", icon: "overview", section: "Overview" }]
    : [{
        href: roles.includes("tutor") && !roles.includes("student") ? "/tutor" : "/dashboard",
        label: roles.includes("tutor") && !roles.includes("student") ? "Tutor dashboard" : "Overview",
        icon: "overview",
      }];
  const portalHome = roles.includes("tutor") && !roles.includes("student") ? "/tutor" : "/dashboard";

  if (mode === "admin") {
    if (canRecords) items.push({ href: "/admin/students", label: "Students", icon: "students", section: "Student operations" });
    if (canVerify) items.push({ href: "/admin/verification", label: "Verification queue", icon: "verification", section: "Student operations" });
    if (canApprove) items.push({ href: "/admin/registrations", label: "Registration approvals", icon: "approvals", section: "Student operations" });
    if (canExams) items.push({ href: "/admin/exams", label: "Exams", icon: "exams", section: "Learning" });
    if (canPublishResults) items.push({ href: "/admin/results", label: "Results", icon: "results", section: "Learning" });
    if (canSubjects) {
      items.push({ href: "/admin/subjects", label: "Subjects", icon: "manage-subjects", section: "Learning" });
      items.push({ href: "/admin/windows", label: "Registration windows", icon: "windows", section: "Learning" });
    }
    if (canTutors) {
      items.push({ href: "/admin/tutors", label: "Tutors", icon: "tutors", section: "Learning" });
      items.push({ href: "/admin/team", label: "Team profiles", icon: "team", section: "Learning" });
      items.push({ href: "/admin/sessions", label: "Sessions", icon: "admin-sessions", section: "Learning" });
    }
    if (canBilling) {
      items.push({ href: "/admin/payments", label: "Payments", icon: "finance", section: "Finance" });
      items.push({ href: "/admin/packages", label: "Packages", icon: "packages", section: "Finance" });
    }
    if (canRefunds) items.push({ href: "/admin/refunds", label: "Refunds", icon: "refunds", section: "Finance" });
    if (canAdminActions) {
      items.push({ href: "/admin/bank-transfer", label: "Bank details", icon: "finance", section: "Finance" });
      items.push({ href: "/admin/website", label: "Website content", icon: "website", section: "Website" });
    }
  } else {
    if (roles.includes("student")) {
      items.push({ href: "/dashboard/subjects", label: "Subjects", icon: "subjects" });
      items.push({ href: "/dashboard/sessions", label: "Sessions", icon: "sessions" });
      items.push({ href: "/dashboard/finance", label: "Finance", icon: "finance" });
      items.push({ href: "/dashboard/attendance", label: "Attendance", icon: "attendance" });
      items.push({ href: "/dashboard/exams", label: "Exam Terminal", icon: "exams" });
      items.push({ href: "/dashboard/results", label: "Results", icon: "results" });
      items.push({ href: "/dashboard/gpa", label: "GPA Calculator", icon: "gpa" });
      items.push({ href: "/dashboard/profile", label: "My profile", icon: "profile" });
      items.push({ href: "/dashboard/id", label: "ID card", icon: "id" });
      items.push({ href: "/dashboard/verification", label: "Verification", icon: "verification" });
    }
    if (roles.includes("tutor") || roles.includes("super_admin")) {
      if (portalHome !== "/tutor") items.push({ href: "/tutor", label: "Tutor dashboard", icon: "tutor" });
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
      }
      if (canRefunds) items.push({ href: "/admin/refunds", label: "Refunds", icon: "refunds" });
      if (canSubjects) {
        items.push({ href: "/admin/subjects", label: "Manage subjects", icon: "manage-subjects" });
        items.push({ href: "/admin/windows", label: "Windows", icon: "windows" });
      }
    }
  }

  return (
    <AppShell items={items} homeHref={mode === "admin" ? "/admin" : portalHome} userLabel={user?.email ?? ""} signOutAction={signOut} mode={mode}>
      {children}
    </AppShell>
  );
}
