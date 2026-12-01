import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { buttonClass } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The page you are looking for could not be found.",
};

export default function NotFound() {
  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto flex min-h-[70dvh] max-w-6xl items-center px-4 py-12">
        <section className="mx-auto w-full max-w-2xl rounded-card border border-border bg-surface p-6 text-center shadow-card sm:p-10">
          <p className="text-sm font-bold tracking-[0.2em] text-accent">404</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">We could not find that page</h1>
          <p className="mx-auto mt-3 max-w-lg text-muted">
            The address may be incorrect, or the page may have moved. You can return to the homepage or open the portal.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/" className={buttonClass("primary", "lg")}>Go to homepage</Link>
            <Link href="/dashboard" className={buttonClass("secondary", "lg")}>Open the portal</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
