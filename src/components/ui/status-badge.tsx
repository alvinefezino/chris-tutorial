import { CheckCircle2, Clock, XCircle, CircleDashed } from "lucide-react";
import { cn } from "@/lib/utils";

export type VerificationStatus = "registered" | "pending_verification" | "verified" | "rejected";

const config: Record<VerificationStatus, { label: string; cls: string; Icon: typeof Clock }> = {
  registered: { label: "Not submitted", cls: "bg-background text-muted border-border", Icon: CircleDashed },
  pending_verification: { label: "Pending review", cls: "bg-warning-bg text-warning border-transparent", Icon: Clock },
  verified: { label: "Verified", cls: "bg-success-bg text-success border-transparent", Icon: CheckCircle2 },
  rejected: { label: "Rejected", cls: "bg-danger-bg text-danger border-transparent", Icon: XCircle },
};

export function StatusBadge({ status }: { status: VerificationStatus }) {
  const { label, cls, Icon } = config[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold", cls)}>
      <Icon size={16} strokeWidth={2} aria-hidden="true" />
      {label}
    </span>
  );
}
