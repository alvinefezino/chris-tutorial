"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastTone = "success" | "error" | "info";

export type ToastInput = {
  tone: ToastTone;
  title: string;
  description?: string;
};

type ToastRecord = ToastInput & { id: number };
type AddToast = (toast: ToastInput) => void;

const ToastContext = createContext<AddToast | null>(null);

const toastStyles: Record<ToastTone, { Icon: LucideIcon; className: string; duration: number }> = {
  success: { Icon: CheckCircle2, className: "border-success/30 border-l-success", duration: 5000 },
  error: { Icon: AlertCircle, className: "border-danger/30 border-l-danger", duration: 12000 },
  info: { Icon: Info, className: "border-accent/30 border-l-accent", duration: 6000 },
};

function ToastItem({ toast, onDismiss }: { toast: ToastRecord; onDismiss: (id: number) => void }) {
  const { Icon, className: toneClassName, duration } = toastStyles[toast.tone];

  useEffect(() => {
    const timeout = window.setTimeout(() => onDismiss(toast.id), duration);
    return () => window.clearTimeout(timeout);
  }, [duration, onDismiss, toast.id]);

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      data-feedback-toast
      className={cn(
        "pointer-events-auto flex min-w-0 items-start gap-3 rounded-card border border-l-4 bg-surface p-4 text-foreground shadow-xl",
        toneClassName,
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
          toast.tone === "error" ? "bg-danger-bg text-danger" : toast.tone === "success" ? "bg-success-bg text-success" : "bg-background text-accent",
        )}
      >
        <Icon size={19} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{toast.title}</p>
        {toast.description ? <p className="mt-1 break-words text-sm text-muted">{toast.description}</p> : null}
      </div>
      <button
        type="button"
        aria-label={`Dismiss ${toast.title} notification`}
        onClick={() => onDismiss(toast.id)}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-background hover:text-foreground"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const nextId = useRef(0);

  const addToast = useCallback<AddToast>((toast) => {
    const id = ++nextId.current;
    setToasts((current) => [...current.slice(-3), { ...toast, id }]);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={addToast}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-4 top-[calc(env(safe-area-inset-top)+4.5rem)] z-[100] mx-auto flex max-h-[calc(100dvh-6rem)] max-w-md flex-col gap-2 overflow-y-auto sm:inset-x-auto sm:right-4 sm:mx-0"
      >
        {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />)}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const addToast = useContext(ToastContext);
  if (!addToast) throw new Error("useToast must be used within ToastProvider.");
  return addToast;
}

export function FeedbackToast({ tone, title, description }: ToastInput) {
  const toast = useToast();
  const lastToast = useRef<string | null>(null);

  useEffect(() => {
    const key = `${tone}\u0000${title}\u0000${description ?? ""}`;
    if (lastToast.current === key) return;
    lastToast.current = key;
    toast({ tone, title, description });
  }, [description, title, toast, tone]);

  return null;
}

export function useActionFeedback(
  result: { error?: string; message?: string } | null | undefined,
  titles: { error?: string; success?: string } = {},
) {
  const toast = useToast();
  const errorTitle = titles.error ?? "Action could not be completed";
  const successTitle = titles.success ?? "Action completed";
  const error = result?.error;
  const message = result?.message;

  useEffect(() => {
    if (error) {
      toast({ tone: "error", title: errorTitle, description: error });
    } else if (message) {
      toast({ tone: "success", title: successTitle, description: message });
    }
  }, [error, errorTitle, message, successTitle, toast]);
}
