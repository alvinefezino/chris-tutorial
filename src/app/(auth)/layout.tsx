import Link from "next/link";
import { Brand } from "@/components/layout/brand";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <Brand />
        <ThemeToggle />
      </header>
      <main className="mx-auto w-full max-w-md px-4 pb-16 pt-8">{children}</main>
      <footer className="mx-auto max-w-md px-4 pb-8 text-sm text-muted">
        <Link href="/" className="underline underline-offset-4">
          Back to homepage
        </Link>
      </footer>
    </div>
  );
}
