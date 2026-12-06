"use client";

import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FeedbackAlert } from "@/components/ui/alert";
import { ConfirmedForm } from "@/components/confirmed-form";
import { useActionFeedback } from "@/components/ui/toast";
import type { ActionState } from "@/app/(auth)/actions";
import { saveExamAnswer, submitExamAttempt } from "./actions";

type Question = {
  question_id: string;
  prompt: string;
  options: string[];
  points: number;
  selected_option: number | null;
};

type ViolationType =
  | "copy"
  | "cut"
  | "paste"
  | "context_menu"
  | "tab_hidden"
  | "window_blur"
  | "fullscreen_exit"
  | "page_exit";

function remainingLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

export function ExamAttempt({
  attemptId,
  deadlineAt,
  questions,
}: {
  attemptId: string;
  deadlineAt: string;
  questions: Question[];
}) {
  const [answers, setAnswers] = useState<Record<string, number>>(() =>
    Object.fromEntries(questions.flatMap((question) =>
      question.selected_option ? [[question.question_id, question.selected_option]] : [],
    )),
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [terminalActive, setTerminalActive] = useState(false);
  const [terminalWarning, setTerminalWarning] = useState<string | null>(null);
  const [violationState, setViolationState] = useState<"sending" | "submitted" | "error" | null>(null);
  const [saving, startSaving] = useTransition();
  const [submitState, submitAction, submitting] = useActionState<ActionState, FormData>(submitExamAttempt, undefined);
  useActionFeedback(submitState, {
    error: "Exam submission failed",
    success: "Exam submitted",
  });
  useActionFeedback(saveError ? { error: saveError } : undefined, {
    error: "Answer could not be saved",
  });
  useActionFeedback(
    violationState === "error"
      ? { error: "The server could not confirm submission. Do not continue the exam." }
      : undefined,
    { error: "Exam submission needs attention" },
  );
  const terminalRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const autoSubmitted = useRef(false);
  const violationSent = useRef(false);
  const pendingViolation = useRef<ViolationType | null>(null);
  const fullscreenRequired = useRef(false);
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((new Date(deadlineAt).getTime() - Date.now()) / 1000)));

  const reportViolation = useCallback(async (violationType: ViolationType, useBeacon = false) => {
    if (violationSent.current || autoSubmitted.current) return;
    violationSent.current = true;
    autoSubmitted.current = true;
    pendingViolation.current = violationType;
    setViolationState("sending");
    const body = JSON.stringify({ attemptId, violationType });

    if (useBeacon && navigator.sendBeacon) {
      const queued = navigator.sendBeacon(
        "/api/exams/violation",
        new Blob([body], { type: "application/json" }),
      );
      if (queued) return;
    }

    try {
      const response = await fetch("/api/exams/violation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        credentials: "same-origin",
        keepalive: true,
      });
      if (!response.ok) throw new Error("The violation could not be recorded.");
      setViolationState("submitted");
    } catch {
      setViolationState("error");
    }
  }, [attemptId]);

  const retryViolationSubmission = useCallback(async () => {
    if (!pendingViolation.current) return;
    setViolationState("sending");
    try {
      const response = await fetch("/api/exams/violation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ attemptId, violationType: pendingViolation.current }),
        credentials: "same-origin",
        keepalive: true,
      });
      if (!response.ok) throw new Error("The violation could not be recorded.");
      setViolationState("submitted");
    } catch {
      setViolationState("error");
    }
  }, [attemptId]);

  useEffect(() => {
    const update = () => {
      const seconds = Math.max(0, Math.ceil((new Date(deadlineAt).getTime() - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0 && !saving && !autoSubmitted.current) {
        autoSubmitted.current = true;
        formRef.current?.requestSubmit();
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [deadlineAt, saving]);

  useEffect(() => {
    const blockClipboard = (event: ClipboardEvent) => {
      event.preventDefault();
      void reportViolation(event.type as "copy" | "cut" | "paste");
    };
    const blockContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      void reportViolation("context_menu");
    };
    const blockClipboardShortcuts = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && ["c", "v", "x"].includes(key)) {
        event.preventDefault();
        void reportViolation(key === "c" ? "copy" : key === "x" ? "cut" : "paste");
      } else if ((event.ctrlKey && key === "insert") || (event.shiftKey && key === "insert")) {
        event.preventDefault();
        void reportViolation(event.shiftKey ? "paste" : "copy");
      }
    };
    const visibilityChanged = () => {
      if (document.visibilityState === "hidden") void reportViolation("tab_hidden");
    };
    const windowBlurred = () => {
      window.setTimeout(() => {
        if (document.visibilityState === "visible") void reportViolation("window_blur");
      }, 400);
    };
    const fullscreenChanged = () => {
      if (fullscreenRequired.current && document.fullscreenElement !== terminalRef.current) {
        void reportViolation("fullscreen_exit");
      }
    };
    const pageHidden = () => {
      if (!autoSubmitted.current) void reportViolation("page_exit", true);
    };
    const historyChanged = () => {
      void reportViolation("page_exit", true);
    };
    const appLinkClicked = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      const destination = new URL(link.href, window.location.href);
      if (destination.origin === window.location.origin && destination.pathname !== window.location.pathname) {
        void reportViolation("page_exit", true);
      }
    };

    document.addEventListener("copy", blockClipboard, true);
    document.addEventListener("cut", blockClipboard, true);
    document.addEventListener("paste", blockClipboard, true);
    document.addEventListener("contextmenu", blockContextMenu, true);
    document.addEventListener("keydown", blockClipboardShortcuts, true);
    document.addEventListener("visibilitychange", visibilityChanged);
    document.addEventListener("fullscreenchange", fullscreenChanged);
    window.addEventListener("blur", windowBlurred);
    window.addEventListener("pagehide", pageHidden);
    window.addEventListener("popstate", historyChanged);
    document.addEventListener("click", appLinkClicked, true);

    return () => {
      document.removeEventListener("copy", blockClipboard, true);
      document.removeEventListener("cut", blockClipboard, true);
      document.removeEventListener("paste", blockClipboard, true);
      document.removeEventListener("contextmenu", blockContextMenu, true);
      document.removeEventListener("keydown", blockClipboardShortcuts, true);
      document.removeEventListener("visibilitychange", visibilityChanged);
      document.removeEventListener("fullscreenchange", fullscreenChanged);
      window.removeEventListener("blur", windowBlurred);
      window.removeEventListener("pagehide", pageHidden);
      window.removeEventListener("popstate", historyChanged);
      document.removeEventListener("click", appLinkClicked, true);
    };
  }, [reportViolation]);

  useEffect(() => {
    if (submitState?.message) autoSubmitted.current = true;
  }, [submitState?.message]);

  const examSubmitted = Boolean(submitState?.message);

  async function enterTerminal() {
    setTerminalWarning(null);
    const element = terminalRef.current;
    if (element?.requestFullscreen) {
      try {
        await element.requestFullscreen();
        fullscreenRequired.current = document.fullscreenElement === element;
      } catch {
        setTerminalWarning("Fullscreen could not be enabled. Copy/paste blocking and tab-switch detection will still be active, but fullscreen exit detection is unavailable.");
      }
    } else {
      setTerminalWarning("Fullscreen is not supported by this browser. Copy/paste blocking and tab-switch detection will still be active.");
    }
    setTerminalActive(true);
  }

  function choose(questionId: string, option: number) {
    setAnswers((current) => ({ ...current, [questionId]: option }));
    setSaveError(null);
    startSaving(async () => {
      const result = await saveExamAnswer(attemptId, questionId, option);
      if (result?.error) setSaveError(result.error);
    });
  }

  return (
    <div ref={terminalRef} className="space-y-5 bg-background" onCopy={(event) => event.preventDefault()} onCut={(event) => event.preventDefault()} onPaste={(event) => event.preventDefault()}>
      {!terminalActive ? (
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Enter Exam Terminal</h2>
            <p className="mt-1 text-sm text-muted">
              The exam timer is already running. Enter fullscreen to continue. Copying, cutting, pasting, opening the context menu,
              switching tabs, or leaving the exam page will submit your attempt immediately.
            </p>
            <p className="mt-2 text-sm text-muted">
              Browser protections are best-effort: this website cannot prevent operating-system or browser-level actions, and
              leaving the page may prevent the violation report from reaching the server.
            </p>
          </div>
          {terminalWarning ? <p role="status" className="rounded-control bg-warning-bg px-3 py-2 text-sm font-semibold text-warning">{terminalWarning}</p> : null}
          {violationState === "sending" ? <p role="alert" className="rounded-control bg-danger-bg px-3 py-2 text-sm font-semibold text-danger">A terminal rule was detected. Submitting your attempt now...</p> : null}
          {violationState === "submitted" ? <p role="alert" className="rounded-control bg-danger-bg px-3 py-2 text-sm font-semibold text-danger">Your attempt was submitted because a terminal rule was detected.</p> : null}
          {violationState === "error" ? (
            <div role="alert" className="space-y-2 rounded-control bg-danger-bg px-3 py-2 text-sm font-semibold text-danger">
              <p>The violation was detected, but the server could not confirm submission. Do not continue the exam.</p>
              <Button type="button" onClick={retryViolationSubmission} variant="danger">Retry submission</Button>
            </div>
          ) : null}
          <Button type="button" onClick={enterTerminal} disabled={violationState !== null}>Enter Exam Terminal</Button>
        </Card>
      ) : (
        <>
          {terminalWarning ? <p role="status" className="rounded-control bg-warning-bg px-3 py-2 text-sm font-semibold text-warning">{terminalWarning}</p> : null}
          <div className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface p-3 shadow-card">
            <p className="font-semibold" aria-live="polite">
              Time remaining: <span className={remaining < 60 ? "text-danger" : "text-accent"}>{remainingLabel(remaining)}</span>
            </p>
            <p className="text-sm text-muted" aria-live="polite">{saving ? "Saving answer..." : "Answers save automatically."}</p>
          </div>

          {saveError ? <FeedbackAlert>{saveError}</FeedbackAlert> : null}
          {submitState?.error ? <FeedbackAlert>{submitState.error}</FeedbackAlert> : null}
          {examSubmitted ? <Link href="/dashboard/exams" className="text-sm font-semibold text-accent underline underline-offset-4">Return to exams</Link> : null}
          {violationState === "sending" ? <p role="alert" className="rounded-control bg-danger-bg px-3 py-2 text-sm font-semibold text-danger">A terminal rule was detected. Submitting your attempt now...</p> : null}
          {violationState === "submitted" ? (
            <Card role="alert" className="space-y-2 border-danger">
              <p className="font-semibold text-danger">Your attempt was submitted because a terminal rule was detected.</p>
              <Link href="/dashboard/exams" className="text-sm font-semibold text-accent underline underline-offset-4">Return to exams</Link>
            </Card>
          ) : null}
          {violationState === "error" ? (
            <div role="alert" className="space-y-2 rounded-control bg-danger-bg px-3 py-2 text-sm font-semibold text-danger">
              <p>The violation was detected, but the server could not confirm submission. Do not continue the exam.</p>
              <Button type="button" onClick={retryViolationSubmission} variant="danger">Retry submission</Button>
            </div>
          ) : null}

          <ol className="space-y-4 select-none">
            {questions.map((question, index) => (
              <li key={question.question_id}>
                <Card className="space-y-4">
                  <fieldset disabled={submitting || remaining === 0 || violationState !== null || examSubmitted}>
                    <legend className="font-semibold">{index + 1}. {question.prompt}</legend>
                    <div className="mt-3 space-y-2">
                      {question.options.map((option, optionIndex) => (
                        <label key={`${question.question_id}-${optionIndex}`} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-control border border-border px-3 py-2 hover:border-accent has-checked:border-accent has-checked:bg-accent/10">
                          <input
                            type="radio"
                            name={`question-${question.question_id}`}
                            value={optionIndex + 1}
                            checked={answers[question.question_id] === optionIndex + 1}
                            onChange={() => choose(question.question_id, optionIndex + 1)}
                            className="mt-1 size-4 accent-accent"
                          />
                          <span>{option}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </Card>
              </li>
            ))}
          </ol>

          <ConfirmedForm
            action={submitAction}
            confirmation={{
              title: "Submit your exam?",
              description: "Submit your answers now? You cannot change them after submission.",
              confirmLabel: "Submit exam",
            }}
            skipConfirmation={() => autoSubmitted.current}
            formRef={(form) => {
              formRef.current = form;
            }}
            onSubmit={() => {
              autoSubmitted.current = true;
            }}
          >
            <input type="hidden" name="attempt_id" value={attemptId} />
            <Button
              type="submit"
              disabled={submitting || saving || violationState !== null || examSubmitted || (Boolean(saveError) && remaining > 0)}
              className="w-full sm:w-auto"
            >
              {submitting ? "Submitting..." : remaining === 0 ? "Submit answers" : "Submit exam"}
            </Button>
          </ConfirmedForm>
        </>
      )}
    </div>
  );
}
