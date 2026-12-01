"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { generateIdQr } from "./actions";

export function IdQr() {
  const [state, action, pending] = useActionState(generateIdQr, undefined);
  return (
    <form action={action} className="space-y-3">
      {state?.qr ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={state.qr} alt="QR code for staff to scan to verify your student status" width={240} height={240} className="rounded-control border border-border bg-white p-2" />
      ) : null}
      {state?.minutes ? <p className="text-sm text-muted">Valid for {state.minutes} minutes. Generating a new code cancels this one.</p> : null}
      {state?.error ? <p role="alert" className="text-sm font-semibold text-danger">{state.error}</p> : null}
      <Button type="submit" disabled={pending}>{pending ? "Generating..." : state?.qr ? "Generate a new QR code" : "Show my QR code"}</Button>
    </form>
  );
}
