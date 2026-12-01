"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  BookOpen, CalendarCheck, CalendarDays, CalendarRange, ClipboardList, ClipboardCheck,
  CreditCard, GraduationCap, IdCard, LayoutDashboard, Library, Package, Receipt,
  RotateCcw, ShieldCheck, UserCog, Users, Globe, UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { LogOut, Menu, X } from "lucide-react";
import { useState } from "react";

export type NavIcon =
  | "overview" | "subjects" | "sessions" | "finance" | "attendance" | "id" | "verification" | "profile"
  | "exams" | "results"
  | "tutor" | "students" | "approvals" | "tutors" | "team" | "admin-sessions"
  | "packages" | "payments" | "refunds" | "manage-subjects" | "windows" | "website";

export type NavItem = { href: string; label: string; icon: NavIcon };

const iconMap: Record<NavIcon, LucideIcon> = {
  overview: LayoutDashboard,
  subjects: BookOpen,
  sessions: CalendarDays,
  finance: CreditCard,
  attendance: CalendarCheck,
  id: IdCard,
  verification: ShieldCheck,
  profile: UserRound,
  exams: ClipboardCheck,
  results: ClipboardList,
  tutor: GraduationCap,
  students: Users,
  approvals: ClipboardList,
  tutors: UserCog,
  team: Users,
  "admin-sessions": ClipboardList,
  packages: Package,
  payments: Receipt,
  refunds: RotateCcw,
  "manage-subjects": Library,
  windows: CalendarRange,
  website: Globe,
};

export function AppShell({
  items,
  userLabel,
  signOutAction,
  children,
}: {
  items: NavItem[];
  userLabel: string;
  signOutAction: () => Promise<void>;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const bottom = items.length > 5 ? items.slice(0, 4) : items;
  const overflow = items.length > 5 ? items.slice(4) : [];
  const isActive = (href: string) =>
    pathname === href || (href.split("/").length > 2 && pathname.startsWith(href));

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-border bg-surface md:flex md:flex-col md:p-4">
        <div className="px-2 py-3">
          <Brand href="/dashboard" />
        </div>
        <nav aria-label="Main" className="mt-4 flex-1 space-y-1">
          {items.map(({ href, label, icon }) => {
            const Icon = iconMap[icon];
            return (
            <Link
              key={href}
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-semibold",
                isActive(href) ? "bg-navy text-white dark:bg-accent dark:text-accent-foreground" : "hover:bg-background",
              )}
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col pb-20 md:pb-0">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-background px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-8">
          <div className="md:hidden">
            <Brand href="/dashboard" />
          </div>
          <p className="hidden truncate text-sm text-muted md:block">{userLabel}</p>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <form action={signOutAction}>
              <button
                type="submit"
                aria-label="Sign out"
                className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface hover:bg-background"
              >
                <LogOut size={18} aria-hidden="true" />
              </button>
            </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>

      {moreOpen ? (
        <div className="fixed inset-x-0 bottom-14 z-20 max-h-[60dvh] overflow-y-auto border-t border-border bg-surface p-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] md:hidden">
          <ul>
            {overflow.map(({ href, label, icon }) => {
              const Icon = iconMap[icon];
              return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={() => setMoreOpen(false)}
                  className="flex min-h-12 items-center gap-3 rounded-control px-3 text-sm font-semibold hover:bg-background"
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </Link>
              </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 grid border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        style={{ gridTemplateColumns: `repeat(${bottom.length + (overflow.length ? 1 : 0)}, minmax(0, 1fr))` }}
      >
        {bottom.map(({ href, label, icon }) => {
          const Icon = iconMap[icon];
          return (
          <Link
            key={href}
            href={href}
            onClick={() => setMoreOpen(false)}
            aria-current={isActive(href) ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold",
              isActive(href) ? "text-accent" : "text-muted",
            )}
          >
            <Icon size={20} aria-hidden="true" />
            {label}
          </Link>
          );
        })}
        {overflow.length ? (
          <button
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={moreOpen}
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted"
          >
            {moreOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            More
          </button>
        ) : null}
      </nav>
    </div>
  );
}
