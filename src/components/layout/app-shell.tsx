"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  Calculator,
  ClipboardList,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  IdCard,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Package,
  RotateCcw,
  ShieldCheck,
  UserCog,
  Users,
  Globe,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import { ThemeToggle } from "@/components/theme-toggle";

export type NavIcon =
  | "overview" | "subjects" | "sessions" | "finance" | "attendance" | "id" | "verification" | "profile"
  | "exams" | "results"
  | "gpa"
  | "tutor" | "students" | "approvals" | "tutors" | "team" | "admin-sessions"
  | "packages" | "refunds" | "manage-subjects" | "windows" | "website";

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
  gpa: Calculator,
  tutor: GraduationCap,
  students: Users,
  approvals: ClipboardList,
  tutors: UserCog,
  team: Users,
  "admin-sessions": ClipboardList,
  packages: Package,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const isActive = (href: string) =>
    pathname === href || (href.split("/").length > 2 && pathname.startsWith(href));

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function handlePointerDown(event: PointerEvent) {
      if (!headerRef.current?.contains(event.target as Node)) setMobileMenuOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="hidden border-r border-border bg-surface lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:p-4">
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

      <div className="flex min-w-0 flex-col">
        <header ref={headerRef} className="sticky top-0 z-40 border-b border-border bg-background px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                ref={menuButtonRef}
                type="button"
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
                aria-controls="portal-mobile-nav"
                onClick={() => setMobileMenuOpen((open) => !open)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-foreground hover:bg-background lg:hidden"
              >
                {mobileMenuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              </button>
              <div className="min-w-0 lg:hidden">
                <Brand href="/dashboard" />
              </div>
              <p className="hidden min-w-0 truncate text-sm text-muted lg:block">{userLabel}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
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
          </div>
          {mobileMenuOpen ? (
            <nav
              id="portal-mobile-nav"
              aria-label="Mobile primary"
              className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-border bg-surface p-3 shadow-card lg:hidden"
            >
              <ul className="grid gap-1">
                {items.map(({ href, label, icon }) => {
                  const Icon = iconMap[icon];
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        aria-current={isActive(href) ? "page" : undefined}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          "flex min-h-12 items-center gap-3 rounded-control px-3 text-sm font-semibold",
                          isActive(href) ? "bg-navy text-white dark:bg-accent dark:text-accent-foreground" : "text-foreground hover:bg-background",
                        )}
                      >
                        <Icon size={18} aria-hidden="true" />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          ) : null}
        </header>
        <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
