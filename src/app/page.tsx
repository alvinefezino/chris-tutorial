import Link from "next/link";
import { BookOpen, CalendarClock, CreditCard, LifeBuoy } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { buttonClass } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { formatNaira } from "@/lib/money";

async function getSubjects() {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("subjects")
      .select("id, code, name, description")
      .eq("is_available", true)
      .order("name");
    return data ?? [];
  } catch {
    return [];
  }
}

async function getSiteContent() {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("public_site_content");
    return (data ?? {}) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function getPackages() {
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("packages")
      .select("id, name, description, price_kobo, pricing, duration_days")
      .eq("is_available", true)
      .order("price_kobo");
    return data ?? [];
  } catch {
    return [];
  }
}

export default async function Home() {
  const [subjects, packages, content] = await Promise.all([getSubjects(), getPackages(), getSiteContent()]);
  const text = (key: string, fallback: string) => typeof content[key] === "string" ? content[key] as string : fallback;
  const steps = Array.isArray(content["public_site.how_steps"])
    ? content["public_site.how_steps"] as string[]
    : ["Register and confirm your email.", "Submit your matriculation number for verification.", "Register your subjects and pick a package."];

  return (
    <div className="min-h-dvh">
      <PublicHeader />

      <main>
        <section className="bg-navy text-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-[3fr_2fr] md:py-20">
            <div>
              <h1 className="max-w-xl text-3xl font-bold leading-tight tracking-tight md:text-5xl">
                {text("public_site.hero_title", "Tutorials for 100-level and carryover students at FUTES Iyin-Ekiti")}
              </h1>
              <p className="mt-4 max-w-xl text-base text-white/85 md:text-lg">
                {text("public_site.hero_description", "Register for your subjects, see tutorial schedules, take practice tests and sit examinations in one place.")}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/register" className={buttonClass("primary", "lg", "bg-white text-navy hover:bg-white/90")}>
                  Create an account
                </Link>
                <Link href="/login" className={buttonClass("secondary", "lg", "border-white/40 bg-transparent text-white hover:bg-white/10")}>
                  Sign in
                </Link>
              </div>
            </div>
            <div className="rounded-card border border-white/20 p-5">
              <h2 className="text-lg font-semibold">{text("public_site.how_title", "How to get started")}</h2>
              <ol className="mt-3 space-y-3 text-white/90">
                {steps.map((step, index) => <li key={`${index}-${step}`}>{index + 1}. {step}</li>)}
              </ol>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-12" aria-labelledby="about-heading">
          <h2 id="about-heading" className="text-2xl font-bold">
            {text("public_site.about_title", "About Chris Tutorial")}
          </h2>
          <p className="mt-4 max-w-3xl text-lg leading-8 text-muted">
            {text("public_site.about_text", "Chris Tutorial provides organised academic support, subject registration, tutorial schedules, attendance and learning resources for 100-level and carryover students.")}
          </p>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="subjects-heading">
          <h2 id="subjects-heading" className="text-2xl font-bold">
            Subjects
          </h2>
          {subjects.length === 0 ? (
            <p className="mt-3 max-w-prose text-muted">
              The subject list will appear here once the administrators publish it.
            </p>
          ) : (
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((s) => (
                <li key={s.id} className="rounded-card border border-border bg-surface p-4">
                  <p className="text-sm text-muted">{s.code}</p>
                  <p className="text-lg font-semibold">{s.name}</p>
                  {s.description ? <p className="mt-1 text-muted">{s.description}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-t border-border bg-surface">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-3">
            <div className="space-y-2">
              <CalendarClock aria-hidden="true" className="text-accent" />
              <h2 className="text-lg font-semibold">Registration windows</h2>
              <p className="text-muted">Deadlines and late registration rules are published here by the administrators.</p>
            </div>
            <div className="space-y-2">
              <CreditCard aria-hidden="true" className="text-accent" />
              <h2 className="text-lg font-semibold">Packages and fees</h2>
              {packages.length === 0 ? (
                <p className="text-muted">Monthly packages per subject or as a bundle. Prices are set by the administrators.</p>
              ) : (
                <ul className="space-y-2">
                  {packages.map((p) => (
                    <li key={p.id}>
                      <span className="font-semibold">{p.name}</span>: {formatNaira(p.price_kobo)}
                      {p.pricing === "per_subject" ? " per subject" : ""} for {p.duration_days} days
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="space-y-2">
              <LifeBuoy aria-hidden="true" className="text-accent" />
              <h2 className="text-lg font-semibold">Support</h2>
              <p className="text-muted">{text("public_site.support_text", "Contact our tutorial support team.")}</p>
              {text("public_site.support_email", "") ? <p className="text-sm text-muted"><a className="font-semibold text-accent underline" href={`mailto:${text("public_site.support_email", "")}`}>{text("public_site.support_email", "")}</a></p> : null}
              {text("public_site.support_phone", "") ? <p className="text-sm text-muted">{text("public_site.support_phone", "")}</p> : null}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-6 text-sm text-muted">
          <BookOpen size={16} aria-hidden="true" />
          Chris Tutorial. A tutorial administration service.
          <Link href="/tutors" className="ml-2 font-semibold text-accent underline underline-offset-4">
            Meet your tutors
          </Link>
          <Link href="/team" className="font-semibold text-accent underline underline-offset-4">
            The Chris Tutorial Team
          </Link>
        </div>
      </footer>
    </div>
  );
}
