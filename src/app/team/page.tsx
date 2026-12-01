import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import { buttonClass } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "The Chris Tutorial Team",
  description: "Meet the people behind Chris Tutorial.",
};

type TeamMember = { name: string; role_title: string | null; bio: string | null; photo_url: string | null };

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("");
}

async function getTeamMembers(): Promise<TeamMember[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("public_team_members");
    return (data ?? []) as TeamMember[];
  } catch {
    return [];
  }
}

export default async function TeamPage() {
  const members = await getTeamMembers();

  return (
    <div className="min-h-dvh">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 md:py-14">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">The Chris Tutorial Team</h1>
        <p className="mt-3 max-w-2xl text-muted">
          The people helping students register, learn, access support, and stay on track.
        </p>

        {members.length === 0 ? (
          <div className="mt-10 max-w-xl rounded-card border border-border bg-surface p-6">
            <p className="font-semibold">Team profiles are coming soon.</p>
            <p className="mt-1 text-muted">Published team members will appear here.</p>
          </div>
        ) : (
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((member) => (
              <li key={`${member.name}-${member.role_title ?? ""}`} className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card">
                {member.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={member.photo_url} alt="" className="aspect-[4/3] w-full rounded-control object-cover" />
                ) : (
                  <div aria-hidden="true" className="flex aspect-[4/3] w-full items-center justify-center rounded-control bg-navy text-3xl font-bold text-white dark:bg-accent dark:text-accent-foreground">
                    {initials(member.name)}
                  </div>
                )}
                <div>
                  <h2 className="text-lg font-semibold break-words">{member.name}</h2>
                  {member.role_title ? <p className="mt-1 text-sm font-semibold text-accent break-words">{member.role_title}</p> : null}
                </div>
                {member.bio ? <p className="whitespace-pre-line text-muted break-words">{member.bio}</p> : null}
              </li>
            ))}
          </ul>
        )}

        <div className="mt-12 flex flex-wrap gap-3">
          <Link href="/tutors" className={buttonClass("secondary", "lg")}>Meet your tutors</Link>
          <Link href="/" className={buttonClass("primary", "lg")}>Back to homepage</Link>
        </div>
      </main>
    </div>
  );
}
