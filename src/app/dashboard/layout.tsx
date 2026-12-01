import { requireUser } from "@/lib/auth";
import { PortalShell } from "@/components/layout/shell-server";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <PortalShell>{children}</PortalShell>;
}
