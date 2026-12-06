"use client";

import { useEffect, useId, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button, buttonClass } from "@/components/ui/button";
import { StatusBadge, type VerificationStatus } from "@/components/ui/status-badge";

type StudentIdCard = {
  userId: string;
  fullName: string;
  matricNo: string | null;
  level: number | null;
  isCarryover: boolean;
  department: string | null;
  programme: string | null;
  verificationStatus: VerificationStatus;
  photoUrl: string | null;
};

export function StudentIdModal({
  closeHref,
  student,
  error,
  warning,
}: {
  closeHref: string;
  student: StudentIdCard | null;
  error: boolean;
  warning: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const router = useRouter();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const close = () => router.replace(closeHref, { scroll: false });
  const initials = student?.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="fixed inset-0 m-auto max-h-[90dvh] w-[min(90vw,42rem)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-card border border-border bg-surface p-0 text-foreground shadow-2xl backdrop:bg-black/50 lg:inset-y-0 lg:left-auto lg:right-8 lg:my-auto lg:w-[min(42rem,calc(100vw-4rem))]"
    >
      <div className="space-y-5 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-lg font-bold">Student ID card</h2>
            <p id={descriptionId} className="mt-1 text-sm text-muted">
              {student ? `Student identification for ${student.fullName}.` : "Student identification card details."}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            aria-label="Close student ID card"
            onClick={close}
            autoFocus
            className="size-10 shrink-0 rounded-full p-0"
          >
            <X size={20} aria-hidden="true" />
          </Button>
        </div>

        {error ? (
          <p role="alert" className="rounded-control border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
            The student ID card could not be loaded. Close this window and try again.
          </p>
        ) : student ? (
          <>
            <div className="flex aspect-[1.586] min-h-[14rem] flex-col overflow-hidden rounded-xl border border-border bg-background shadow-card">
              <header className="flex items-center justify-between gap-3 bg-navy px-4 py-3 text-white">
                <div>
                  <p className="text-sm font-bold tracking-wide">CHRIS TUTORIAL</p>
                  <p className="text-[0.65rem] font-medium uppercase tracking-[0.16em] text-white/75">Student identification</p>
                </div>
                <StatusBadge status={student.verificationStatus} />
              </header>
              <div className="grid min-h-0 flex-1 grid-cols-[4.5rem_1fr] items-center gap-3 p-3 sm:grid-cols-[6rem_1fr] sm:gap-4 sm:p-5">
                <div className="flex size-[4.5rem] items-center justify-center overflow-hidden rounded-lg border border-border bg-surface text-lg font-bold text-muted sm:size-24">
                  {student.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={student.photoUrl} alt={`${student.fullName}'s student photo`} className="size-full object-cover" />
                  ) : (
                    initials || "CT"
                  )}
                </div>
                <div className="min-w-0 space-y-2">
                  <div>
                    <p className="text-[0.65rem] uppercase tracking-wide text-muted">Student name</p>
                    <p className="truncate text-base font-bold sm:text-lg">{student.fullName}</p>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <div className="min-w-0">
                      <dt className="text-[0.65rem] text-muted">Matriculation number</dt>
                      <dd className="break-all text-xs font-semibold sm:text-sm">{student.matricNo ?? "Not submitted"}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.65rem] text-muted">Level</dt>
                      <dd className="text-xs font-semibold sm:text-sm">{student.isCarryover ? "Carryover" : student.level ? `${student.level}-level` : "Not set"}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.65rem] text-muted">Department</dt>
                      <dd className="truncate text-xs font-semibold sm:text-sm">{student.department ?? "Not set"}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.65rem] text-muted">Programme</dt>
                      <dd className="truncate text-xs font-semibold sm:text-sm">{student.programme ?? "Not set"}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
            {warning ? (
              <p role="status" className="text-sm text-warning">
                Some optional ID card details could not be loaded.
              </p>
            ) : null}
            <div className="flex flex-wrap justify-end gap-3">
              <Button type="button" variant="secondary" onClick={close}>Close</Button>
              <Link
                href={`/admin/students/${student.userId}`}
                className={buttonClass("primary")}
              >
                Open full Profile
              </Link>
            </div>
          </>
        ) : null}
      </div>
    </dialog>
  );
}
