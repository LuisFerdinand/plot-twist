import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t-2 border-line bg-surface/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Logo className="h-9" />
          <p className="max-w-xs text-sm text-muted">Good friends. Bad decisions. Unexpected twists.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-muted">
          <Link href="/games" className="hover:text-fg">Games</Link>
          <Link href="/how-to-play" className="hover:text-fg">How to play</Link>
          <Link href="/rules" className="hover:text-fg">Privacy &amp; community rules</Link>
          <Link href="/join" className="hover:text-fg">Join a party</Link>
        </nav>
      </div>
    </footer>
  );
}
