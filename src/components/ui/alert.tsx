import { AlertCircle, CheckCircle2, CircleAlert } from "lucide-react";
import type { AriaRole, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type AlertTone = "danger" | "success" | "warning";

const alertStyles: Record<AlertTone, { Icon: typeof AlertCircle; className: string; role: AriaRole }> = {
  danger: { Icon: AlertCircle, className: "border-danger/25 bg-danger-bg text-danger", role: "alert" },
  success: { Icon: CheckCircle2, className: "border-success/25 bg-success-bg text-success", role: "status" },
  warning: { Icon: CircleAlert, className: "border-warning/25 bg-warning-bg text-warning", role: "status" },
};

export function FeedbackAlert({
  tone = "danger",
  heading,
  children,
  className,
  role,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: AlertTone; heading?: string }) {
  const { Icon, className: toneClassName, role: defaultRole } = alertStyles[tone];

  return (
    <div
      role={role ?? defaultRole}
      className={cn("flex min-w-0 items-start gap-3 rounded-control border px-3 py-3 text-sm", toneClassName, className)}
      {...props}
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface/70">
        <Icon size={18} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        {heading ? <p className="font-semibold">{heading}</p> : null}
        <div className={heading ? "mt-0.5" : "font-semibold"}>{children}</div>
      </div>
    </div>
  );
}
