import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { UserMenu } from "./user-menu";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b-2 border-line bg-bg/95 sm:bg-bg/90 sm:backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Logo preload />
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 md:flex">
          <Link href="/games" className="rounded-xl px-3 py-2 font-display text-sm font-bold text-muted hover:text-fg">
            Games
          </Link>
          <Link href="/how-to-play" className="rounded-xl px-3 py-2 font-display text-sm font-bold text-muted hover:text-fg">
            How to play
          </Link>
          <Link href="/rules" className="rounded-xl px-3 py-2 font-display text-sm font-bold text-muted hover:text-fg">
            Party rules
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="surface" size="sm" className="hidden sm:inline-flex">
            <Link href="/join">Join</Link>
          </Button>
          <UserMenu fallback={<div className="h-9 w-20" aria-hidden />} />
        </div>
      </div>
    </header>
  );
}
