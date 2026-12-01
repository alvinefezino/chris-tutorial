import { redirect } from "next/navigation";
import { getRoles, requireUser } from "@/lib/auth";
import { PortalShell } from "@/components/layout/shell-server";

export default async function TutorLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const roles = await getRoles();
  if (!roles.includes("tutor") && !roles.includes("super_admin")) redirect("/dashboard");
  return <PortalShell>{children}</PortalShell>;
}
