import { redirect } from "next/navigation";
import { getRoles, isStaff, requireUser } from "@/lib/auth";
import { PortalShell } from "@/components/layout/shell-server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const roles = await getRoles();
  if (!isStaff(roles)) redirect("/dashboard");
  return <PortalShell mode="admin">{children}</PortalShell>;
}
