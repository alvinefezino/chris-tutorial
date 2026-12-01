"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FeedbackAlert } from "@/components/ui/alert";
import { useActionFeedback } from "@/components/ui/toast";
import { formatNaira, priceBreakdown } from "@/lib/money";
import { startCheckout } from "../../actions";

type Subject = { id: string; name: string; registered: boolean; currentEnd: string | null; newEnd: string };

export function CheckoutForm(props: {
  packageId: string;
  perSubject: boolean;
  priceKobo: number;
  discountPercent: number;
  subjects: Subject[];
  fixedBlocked: boolean;
  initialTotal: string;
}) {
  const [state, action, pending] = useActionState(startCheckout, undefined);
  useActionFeedback(state, { error: "Checkout could not be prepared" });
  const eligible = props.subjects.filter((s) => s.registered);
  const [chosen, setChosen] = useState<string[]>([]);

  const count = props.perSubject ? chosen.length : props.subjects.length;
  const b = priceBreakdown({ priceKobo: props.priceKobo, perSubject: props.perSubject, count, discountPercent: props.discountPercent });
  const blocked = props.perSubject ? chosen.length === 0 : props.fixedBlocked;

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="package" value={props.packageId} />

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">{props.perSubject ? "Choose subjects" : "Included subjects"}</h2>
        <ul className="space-y-3">
          {props.subjects.map((s) => {
            const checked = chosen.includes(s.id);
            return (
              <li key={s.id} className="space-y-1">
                {props.perSubject ? (
                  <label className="flex min-h-11 items-center gap-3 font-semibold">
                    <input
                      type="checkbox"
                      name="subjects"
                      value={s.id}
                      disabled={!s.registered}
                      checked={checked}
                      onChange={(e) => setChosen((c) => (e.target.checked ? [...c, s.id] : c.filter((x) => x !== s.id)))}
                      className="size-5"
                    />
                    {s.name}
                  </label>
                ) : (
                  <p className="font-semibold">{s.name}</p>
                )}
                {!s.registered ? (
                  <p className="text-sm text-danger">You are not registered for this subject yet.</p>
                ) : props.perSubject && !checked ? null : (
                  <p className="text-sm text-muted">
                    {s.currentEnd ? `Active until ${s.currentEnd}. Extends to ${s.newEnd}.` : `Access until ${s.newEnd}.`}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {props.perSubject && eligible.length === 0 ? <p className="text-sm text-danger">Register for a subject in this package first.</p> : null}
        {props.fixedBlocked ? <p className="text-sm text-danger">This package needs an approved registration for every included subject.</p> : null}
        {!props.perSubject && !props.fixedBlocked ? <p className="sr-only">{props.initialTotal}</p> : null}
      </Card>

      <Card className="space-y-2" aria-live="polite">
        <h2 className="text-lg font-semibold">Price</h2>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt>{props.perSubject ? `Subtotal (${count} subject${count === 1 ? "" : "s"})` : "Package price"}</dt><dd>{formatNaira(b.base)}</dd></div>
          {props.discountPercent > 0 ? <div className="flex justify-between text-success"><dt>Discount ({props.discountPercent}%)</dt><dd>-{formatNaira(b.discount)}</dd></div> : null}
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold"><dt>Total payable</dt><dd>{formatNaira(b.total)}</dd></div>
        </dl>
        <p className="text-sm text-muted">Transfer to the tutorial account and submit your transfer reference with a receipt image. Access starts after staff verify the transfer.</p>
      </Card>

      {state?.error ? <FeedbackAlert>{state.error}</FeedbackAlert> : null}
      <Button type="submit" size="lg" disabled={pending || blocked} className="w-full">
        {pending ? "Preparing transfer..." : `Continue with ${formatNaira(b.total)} bank transfer`}
      </Button>
    </form>
  );
}
