import Link from "next/link";
import { Brand } from "./brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui/button";

export function PublicHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Brand />
        <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
          <Link href="/tutors" className={buttonClass("ghost")}>
            Meet your tutors
          </Link>
          <Link href="/team" className={buttonClass("ghost")}>
            Our team
          </Link>
          <Link href="/login" className={buttonClass("ghost")}>
            Sign in
          </Link>
          <Link href="/dashboard" className={buttonClass("ghost")}>
            Portal
          </Link>
          <Link href="/register" className={buttonClass("primary")}>
            Register
          </Link>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
