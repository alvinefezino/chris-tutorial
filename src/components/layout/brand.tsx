import Link from "next/link";

/** Text wordmark only. Replace with the official logo once the university supplies it. */
export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex flex-col leading-tight">
      <span className="text-base font-bold tracking-tight">Chris Tutorial</span>
    </Link>
  );
}
