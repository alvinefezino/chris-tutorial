"use client";

import { useSyncExternalStore } from "react";
import { buttonClass } from "@/components/ui/button";

const NOTICE_STORAGE_KEY = "ct_cookie_notice_acknowledged";
const NOTICE_EVENT = "ct-cookie-notice-acknowledged";
let acknowledgedInMemory = false;

function hasSavedConsentChoice() {
  const choice = window.localStorage.getItem(NOTICE_STORAGE_KEY);
  return choice === "accepted" || choice === "declined";
}

function subscribeToNotice(callback: () => void) {
  window.addEventListener(NOTICE_EVENT, callback);
  return () => window.removeEventListener(NOTICE_EVENT, callback);
}

function getAcknowledgedSnapshot() {
  return acknowledgedInMemory || hasSavedConsentChoice();
}

function getServerSnapshot() {
  return true;
}

function saveConsentChoice(choice: "accepted" | "declined") {
  window.localStorage.setItem(NOTICE_STORAGE_KEY, choice);
  acknowledgedInMemory = true;
  window.dispatchEvent(new Event(NOTICE_EVENT));
}

export function CookieManager() {
  const acknowledged = useSyncExternalStore(subscribeToNotice, getAcknowledgedSnapshot, getServerSnapshot);

  if (acknowledged) return null;

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-24 z-40 flex min-w-0 justify-center md:inset-x-0 md:bottom-4">
      <section
        id="cookie-settings-panel"
        aria-labelledby="cookie-settings-title"
        className="pointer-events-auto max-h-[70dvh] min-w-0 w-full max-w-xl overflow-y-auto rounded-card border border-border bg-surface p-4 shadow-card sm:p-5"
      >
        <h2 id="cookie-settings-title" className="text-base font-bold">Cookie settings</h2>
        <p className="mt-1 text-sm text-muted">
          Essential cookies support sign-in and account security. Optional analytics and advertising cookies are not currently used.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-background px-3 py-3">
          <div>
            <p className="text-sm font-semibold">Essential cookies</p>
            <p className="text-xs text-muted">Required for the portal to work.</p>
          </div>
          <span className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-muted">
            Always active
          </span>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => saveConsentChoice("declined")}
            className={buttonClass("secondary")}
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => saveConsentChoice("accepted")}
            className={buttonClass("primary")}
          >
            Accept all
          </button>
        </div>
      </section>
    </div>
  );
}
