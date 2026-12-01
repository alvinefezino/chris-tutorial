import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function safeNext(next: string | null | undefined, fallback = "/dashboard") {
  if (!next) return fallback;
  return next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : fallback;
}

/** PostgREST returns a single related row as an object or a one-item array depending on the relation. */
export function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
}

/** Map a Postgres exception message to a safe, readable message. */
export function rpcMessage(message: string, map: Record<string, string>, fallback: string) {
  const key = Object.keys(map).find((k) => message.includes(k));
  return key ? map[key] : fallback;
}
