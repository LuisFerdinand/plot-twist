"use client";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  Bot,
  Flag,
  FlaskConical,
  HeartPulse,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Radio,
  Search,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { signOut } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { AdminProvider, useAdmin, type AdminUser } from "./admin-context";
import { RoomDrawer } from "./rooms";
import { ago, Led } from "./ui";

interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  badge?: (o: ReturnType<typeof useAdmin>["overview"]) => number | undefined;
  group: "Monitor" | "Content" | "Tools" | "People";
}

export const NAV: NavItem[] = [
  { path: "", label: "Overview", icon: LayoutDashboard, group: "Monitor" },
  { path: "/parties", label: "Parties", icon: Radio, group: "Monitor", badge: (o) => (o ? o.rooms.lobby + o.rooms.playing || undefined : undefined) },
  { path: "/health", label: "Health", icon: HeartPulse, group: "Monitor" },
  { path: "/questions", label: "Questions", icon: MessageSquareText, group: "Content" },
  { path: "/reports", label: "Reports", icon: Flag, group: "Content", badge: (o) => o?.openReports || undefined },
  { path: "/playtest", label: "Playtest", icon: FlaskConical, group: "Tools" },
  { path: "/bots", label: "Bot Lab", icon: Bot, group: "Tools" },
  { path: "/users", label: "Users", icon: Users, group: "People" },
];

export function AdminShell({ base, admin, children }: { base: string; admin: AdminUser; children: React.ReactNode }) {
  return (
    <AdminProvider base={base} admin={admin}>
      <ShellFrame>{children}</ShellFrame>
    </AdminProvider>
  );
}

function useActive() {
  const { base } = useAdmin();
  const pathname = usePathname();
  return (path: string) => {
    const href = base + path;
    return path === "" ? pathname === base || pathname === `${base}/` : pathname === href || pathname.startsWith(`${href}/`);
  };
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const { inspecting, inspect, refresh } = useAdmin();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = usePathname();

  // Close the mobile drawer on navigation.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  // Titles are set here, not in page metadata, so the document a non-admin
  // receives (a 404) never names admin sections.
  const isActive = useActive();
  const section = NAV.find((n) => isActive(n.path))?.label ?? "Overview";
  useEffect(() => {
    document.title = `${section} · Control Room`;
  }, [section]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative min-h-dvh w-full bg-bg text-fg">
      {/* Ambient brand glow */}
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-40 -top-40 size-[34rem] rounded-full bg-brand/10 blur-[120px]" />
        <div className="absolute -right-40 top-1/3 size-[30rem] rounded-full bg-accent/[0.06] blur-[120px]" />
      </div>

      <div className="relative flex min-h-dvh gap-4 p-3 sm:p-4">
        <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] w-64 shrink-0 lg:block">
          <Sidebar />
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
            <div className="absolute inset-y-3 left-3 w-72 animate-[pt-slide-in_0.2s_ease-out]">
              <Sidebar onClose={() => setMobileOpen(false)} />
            </div>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <Topbar onMenu={() => setMobileOpen(true)} onSearch={() => setPaletteOpen(true)} />
          <main id="main" className="min-w-0 flex-1 pb-8">
            {children}
          </main>
        </div>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      {inspecting && <RoomDrawer roomId={inspecting} onClose={() => inspect(null)} onChanged={refresh} />}
    </div>
  );
}

/* ---------------------------------------------------------------- sidebar */

function Sidebar({ onClose }: { onClose?: () => void }) {
  const { base, overview } = useAdmin();
  const isActive = useActive();
  const groups = ["Monitor", "Content", "Tools", "People"] as const;
  return (
    <nav aria-label="Admin" className="flex h-full flex-col rounded-[1.5rem] border border-white/[0.07] bg-surface/70 p-3 backdrop-blur-xl">
      <div className="flex items-center justify-between gap-2 px-2 pb-4 pt-2">
        <Link href={base} className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl border-2 border-black bg-action shadow-hard-sm">
            <Image src="/assets/brand/wheel-badge.webp" alt="" width={24} height={24} className="size-6" />
          </span>
          <span className="leading-tight">
            <span className="block font-display text-lg font-bold">Plot Twist</span>
            <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-muted">Control room</span>
          </span>
        </Link>
        {onClose && (
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-xl text-muted hover:bg-white/5 hover:text-fg" aria-label="Close navigation">
            <X className="size-5" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-1">
        {groups.map((g) => (
          <div key={g}>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted/70">{g}</p>
            <ul className="space-y-0.5">
              {NAV.filter((n) => n.group === g).map((n) => {
                const active = isActive(n.path);
                const badge = n.badge?.(overview);
                return (
                  <li key={n.path}>
                    <Link
                      href={base + n.path}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors",
                        active ? "bg-gradient-to-r from-brand/25 to-brand/5 text-fg ring-1 ring-inset ring-brand/40" : "text-muted hover:bg-white/[0.04] hover:text-fg",
                      )}
                    >
                      <n.icon className={cn("size-[18px] shrink-0", active ? "text-brand" : "text-muted group-hover:text-fg")} />
                      <span className="flex-1">{n.label}</span>
                      {badge !== undefined && (
                        <span className={cn("rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold", n.path === "/reports" ? "bg-danger/20 text-danger" : "bg-action/15 text-action")}>{badge}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-3 space-y-2">
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-gradient-to-br from-brand/30 via-surface to-surface p-4">
          <Languages className="size-5 text-info" />
          <p className="mt-2 font-display text-sm font-bold">Bilingual library</p>
          <p className="mt-0.5 text-xs text-muted">Every question in English and Bahasa Indonesia.</p>
          <Link
            href={`${base}/questions`}
            className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-xl border-2 border-black bg-action px-3 text-xs font-bold text-ink shadow-hard-sm transition-transform hover:-translate-y-0.5"
          >
            Manage questions <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
        <Link href="/" className="flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm text-muted hover:bg-white/[0.04] hover:text-fg">
          <ArrowUpRight className="size-4 rotate-[-90deg]" /> Back to the site
        </Link>
      </div>
    </nav>
  );
}

/* ----------------------------------------------------------------- topbar */

function Topbar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const { base, admin, overview, error, updatedAt } = useAdmin();
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const reports = overview?.openReports ?? 0;
  return (
    <header className="sticky top-3 z-30 flex items-center gap-2 rounded-[1.25rem] border border-white/[0.07] bg-surface/70 p-2 backdrop-blur-xl sm:top-4 sm:gap-3">
      <button type="button" onClick={onMenu} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-white/5 hover:text-fg lg:hidden" aria-label="Open navigation">
        <Menu className="size-5" />
      </button>

      <button
        type="button"
        onClick={onSearch}
        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/[0.07] bg-bg/60 px-3 text-left text-sm text-muted transition-colors hover:border-white/15 sm:max-w-md"
      >
        <Search className="size-4 shrink-0" />
        <span className="truncate">Jump to a page or party code…</span>
        <kbd className="ml-auto hidden rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </button>

      <p className="hidden items-center gap-2 px-2 font-mono text-xs text-muted md:flex" aria-live="polite">
        <Led on={!error} warn={Boolean(error)} />
        {error ? <span className="text-danger">{error}</span> : updatedAt ? `Live · ${ago(updatedAt, Math.max(now, updatedAt))}` : "Connecting…"}
      </p>

      <Link href={`${base}/reports`} className="relative grid size-10 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-bg/60 text-muted hover:text-fg" aria-label={`Reports${reports ? `, ${reports} open` : ""}`}>
        <Bell className="size-[18px]" />
        {reports > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-danger ring-2 ring-surface" />}
      </Link>

      <div className="flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.07] bg-bg/60 py-1 pl-1 pr-1 sm:pr-2">
        {admin.avatar ? (
          <PlayerAvatar avatar={admin.avatar} name={admin.name} size={32} />
        ) : (
          <span className="grid size-8 place-items-center rounded-lg bg-brand font-display text-sm font-bold text-ink">{admin.name.slice(0, 2).toUpperCase()}</span>
        )}
        <span className="hidden min-w-0 leading-tight sm:block">
          <span className="block max-w-32 truncate text-sm font-semibold">{admin.name}</span>
          <span className="block text-[11px] text-muted">Administrator</span>
        </span>
        <button
          type="button"
          aria-label="Sign out"
          title="Sign out"
          className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg"
          onClick={async () => {
            await signOut();
            router.push("/");
            router.refresh();
          }}
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </header>
  );
}

/* --------------------------------------------------------- command palette */

function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { base, liveRooms, inspect } = useAdmin();
  const router = useRouter();
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const pages = useMemo(() => NAV.filter((n) => !query || n.label.toLowerCase().includes(query)), [query]);
  const rooms = useMemo(
    () => (query.length >= 2 ? liveRooms.filter((r) => r.code.toLowerCase().includes(query) || r.name.toLowerCase().includes(query)).slice(0, 6) : []),
    [liveRooms, query],
  );
  function close() {
    onOpenChange(false);
    setQ("");
  }
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent title="Jump to" description="Pages, or a live party by code or name." className="sm:max-w-xl">
        <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-bg px-3">
          <Search className="size-4 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              if (rooms[0]) {
                inspect(rooms[0].id);
                close();
              } else if (pages[0]) {
                router.push(base + pages[0].path);
                close();
              }
            }}
            placeholder="Questions, ABC123…"
            className="min-h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
            aria-label="Search"
          />
        </label>
        <div className="mt-3 max-h-80 space-y-3 overflow-y-auto">
          {rooms.length > 0 && (
            <div>
              <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Live parties</p>
              {rooms.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    inspect(r.id);
                    close();
                  }}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-white/5"
                >
                  <span className="font-mono font-bold text-reward">{r.code}</span>
                  <span className="truncate">{r.name}</span>
                  <span className="ml-auto text-xs text-muted">{r.status}</span>
                </button>
              ))}
            </div>
          )}
          <div>
            <p className="mb-1 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Pages</p>
            {pages.length === 0 && <p className="px-3 py-2 text-sm text-muted">No matching page.</p>}
            {pages.map((p) => (
              <Link key={p.path} href={base + p.path} onClick={close} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm hover:bg-white/5">
                <p.icon className="size-4 text-muted" />
                {p.label}
              </Link>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
