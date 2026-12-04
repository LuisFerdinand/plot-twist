import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** `preload` for server-rendered headers (adds a <link rel=preload>); client-rendered headers get eager loading. */
export function Logo({ className, href = "/", preload }: { className?: string; href?: string | null; preload?: boolean }) {
  const img = (
    <Image
      src="/assets/brand/logo.webp"
      alt="Plot Twist"
      width={560}
      height={218}
      preload={preload}
      loading="eager"
      className={cn("h-10 w-auto rounded-lg", className)}
    />
  );
  if (!href) return img;
  return (
    <Link href={href} aria-label="Plot Twist home" className="inline-flex shrink-0">
      {img}
    </Link>
  );
}
