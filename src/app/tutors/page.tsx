import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { buttonClass } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Meet your tutors",
  description: "The tutors who teach at Chris Tutorial, and the subjects they cover.",
};

type Tutor = { display_name: string; headline: string | null; bio: string | null; subjects: string[]; photo_url: string | null };

async function getTutors(): Promise<Tutor[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_tutors");
  if (error) throw new Error("Published tutor profiles could not be loaded.");
  const rows = (data ?? []) as Array<Omit<Tutor, "photo_url"> & { photo_path: string | null }>;
  return Promise.all(rows.map(async (tutor) => {
    let photoUrl: string | null = null;
    if (tutor.photo_path) {
      const { data: signedPhoto, error: photoError } = await supabase.storage
        .from("tutor-photos")
        .createSignedUrl(tutor.photo_path, 60 * 60);
      if (photoError) throw new Error("A published tutor photo could not be loaded.");
      photoUrl = signedPhoto.signedUrl;
    }
    return {
      ...tutor,
      photo_url: photoUrl,
    };
  }));
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export default async function TutorsPage() {
  const tutors = await getTutors();

  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 md:py-14">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Meet your tutors</h1>
        <p className="mt-3 max-w-2xl text-muted">
          These are the tutors who run our sessions. Each profile is written by the tutor and approved by an administrator before it appears here.
        </p>

        {tutors.length === 0 ? (
          <div className="mt-10 max-w-xl rounded-card border border-border bg-surface p-6">
            <p className="font-semibold">Tutor profiles are coming soon.</p>
            <p className="mt-1 text-muted">They appear here once tutors have written their profiles and an administrator has approved them.</p>
          </div>
        ) : (
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tutors.map((t) => (
              <li key={t.display_name} className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card">
                <div className="flex items-center gap-4">
                  {t.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={t.photo_url}
                      alt=""
                      className="size-14 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <div aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-navy text-lg font-bold text-white dark:bg-accent dark:text-accent-foreground">
                      {initials(t.display_name)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold break-words">{t.display_name}</h2>
                    {t.headline ? <p className="text-sm text-muted break-words">{t.headline}</p> : null}
                  </div>
                </div>
                {t.subjects.length > 0 ? (
                  <ul className="flex flex-wrap gap-2" aria-label={`Subjects taught by ${t.display_name}`}>
                    {t.subjects.map((s) => (
                      <li key={s} className="rounded-full border border-border px-3 py-1 text-sm font-semibold">
                        {s}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {t.bio ? <p className="whitespace-pre-line text-muted break-words">{t.bio}</p> : null}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-12 flex flex-wrap gap-3">
          <Link href="/register" className={buttonClass("primary", "lg")}>
            Create an account
          </Link>
          <Link href="/" className={buttonClass("secondary", "lg")}>
            Back to homepage
          </Link>
        </div>
      </main>
    </div>
  );
}
