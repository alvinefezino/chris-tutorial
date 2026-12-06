"use client";

import { useRef, useState } from "react";
import type { FormEvent, FormEventHandler, FormHTMLAttributes } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type Confirmation = {
  title: string;
  description: string;
  confirmLabel: string;
};

type Props = Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  action: (formData: FormData) => void | Promise<void>;
  confirmation: Confirmation;
  skipConfirmation?: (submitter: HTMLElement | null) => boolean;
  onSubmit?: FormEventHandler<HTMLFormElement>;
  formRef?: (form: HTMLFormElement | null) => void;
};

export function ConfirmedForm({
  action,
  confirmation,
  skipConfirmation,
  onSubmit,
  formRef: externalFormRef,
  children,
  ...formProps
}: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const submitterRef = useRef<HTMLButtonElement | HTMLInputElement | null>(null);
  const confirmedSubmission = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirmedSubmission.current) {
      confirmedSubmission.current = false;
      onSubmit?.(event);
      return;
    }

    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (skipConfirmation?.(submitter)) {
      onSubmit?.(event);
      return;
    }

    event.preventDefault();
    submitterRef.current =
      submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement
        ? submitter
        : null;
    setConfirmOpen(true);
  }

  function confirmSubmission() {
    const form = formRef.current;
    if (!form) return;

    confirmedSubmission.current = true;
    setConfirmOpen(false);
    const submitter = submitterRef.current;
    if (submitter?.form === form) form.requestSubmit(submitter);
    else form.requestSubmit();
  }

  return (
    <>
      <form
        ref={(form) => {
          formRef.current = form;
          externalFormRef?.(form);
        }}
        action={action}
        onSubmit={handleSubmit}
        {...formProps}
      >
        {children}
      </form>
      <ConfirmDialog
        open={confirmOpen}
        title={confirmation.title}
        description={confirmation.description}
        confirmLabel={confirmation.confirmLabel}
        onConfirm={confirmSubmission}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
