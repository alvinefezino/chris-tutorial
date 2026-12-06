import Image from "next/image";
import Link from "next/link";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 leading-tight">
      <Image
        src="/chris-tutorial-logo.png"
        alt=""
        width={48}
        height={48}
        className="size-12 shrink-0 rounded-full object-cover"
        priority
      />
      <span className="text-base font-bold tracking-tight">Chris Tutorial</span>
    </Link>
  );
}
