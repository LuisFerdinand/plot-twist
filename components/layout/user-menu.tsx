"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutDashboard, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { signOut, useSession } from "@/lib/auth-client";

export function UserMenu({ fallback }: { fallback?: React.ReactNode }) {
  const { data, isPending } = useSession();
  const router = useRouter();
  if (isPending) return <>{fallback}</>;
  if (!data) {
    return (
      <Button asChild variant="action" size="sm">
        <Link href="/sign-in">Sign in</Link>
      </Button>
    );
  }
  const user = data.user as typeof data.user & { avatar?: string | null; role?: string | null };
  return (
    <div className="flex items-center gap-1">
      {user.role === "admin" && (
        <Link href="/admin" className="grid size-10 place-items-center rounded-xl text-action hover:bg-white/5" aria-label="Admin control room" title="Control room">
          <ShieldCheck className="size-4" />
        </Link>
      )}
      <Link href="/dashboard" className="hidden items-center gap-2 rounded-xl px-2 py-1 hover:bg-white/5 sm:flex" aria-label="Dashboard">
        <LayoutDashboard className="size-4 text-muted" />
      </Link>
      <Link href="/profile" className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-white/5" aria-label="Profile">
        {user.avatar ? <PlayerAvatar avatar={user.avatar} name={user.name} size={32} /> : <UserRound className="size-5" />}
        <span className="hidden max-w-28 truncate font-display text-sm font-bold lg:inline">{user.name}</span>
      </Link>
      <button
        type="button"
        aria-label="Sign out"
        className="grid size-10 place-items-center rounded-xl text-muted hover:bg-white/5 hover:text-fg"
        onClick={async () => {
          await signOut();
          router.push("/");
          router.refresh();
        }}
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}
