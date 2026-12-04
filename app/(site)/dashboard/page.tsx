import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { History, Plus, Radio, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { getUser } from "@/lib/server/actor";
import { getDashboard } from "@/lib/server/snapshot";

export const metadata: Metadata = { title: "Dashboard" };

function fmt(d: Date | null) {
  return d ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(d) : "";
}

async function Dashboard() {
  const user = await getUser();
  if (!user) redirect("/sign-in?next=/dashboard");
  const data = await getDashboard(user.id);
  const live = [...data.activeRooms];
  for (const h of data.hosted) if (h.live && !live.some((r) => r.id === h.id)) live.push(h);
  const stats = [
    { label: "Parties played", value: data.stats?.partiesPlayed ?? 0 },
    { label: "Parties hosted", value: data.stats?.partiesHosted ?? 0 },
    { label: "Games played", value: data.stats?.gamesPlayed ?? 0 },
    { label: "Party wins", value: data.stats?.partyWins ?? 0 },
    { label: "Awards", value: data.stats?.awardsEarned ?? 0 },
  ];
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionLabel>Dashboard</SectionLabel>
          <h1 className="mt-3 break-words font-display text-5xl font-bold">Hey, {user.name}</h1>
        </div>
        <Button asChild size="lg">
          <Link href="/create-party">
            <Plus /> New party
          </Link>
        </Button>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s) => (
          <Panel key={s.label} className="p-4">
            <p className="font-mono text-3xl font-bold text-action">{s.value}</p>
            <p className="text-xs font-bold uppercase tracking-wide text-muted">{s.label}</p>
          </Panel>
        ))}
      </div>

      <section className="mt-10">
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold">
          <Radio className="size-6 text-accent" /> Live parties
        </h2>
        {live.length === 0 ? (
          <p className="mt-3 text-muted">No live parties right now.</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {live.map((r) => (
              <li key={r.id}>
                <Link href={`/party/${r.id}`} className="block rounded-3xl border-2 border-line bg-surface p-4 transition-colors hover:border-action">
                  <p className="font-display text-xl font-bold">{r.name}</p>
                  <p className="mt-1 text-sm text-muted">
                    <span className="font-mono text-reward">{r.code}</span> · {r.status === "playing" ? "In progress" : "In lobby"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold">
          <History className="size-6 text-info" /> Party history
        </h2>
        {data.history.length === 0 ? (
          <p className="mt-3 text-muted">Finished parties show up here with their recap.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {data.history.map((h) => (
              <li key={h.id}>
                <Link href={`/recap/${h.id}`} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-line bg-surface p-3 hover:border-info">
                  <span className="font-display font-bold">{h.name}</span>
                  <span className="flex items-center gap-2 text-sm text-muted">
                    {fmt(h.completedAt)} <Trophy className="size-4 text-reward" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-surface" aria-busy="true" />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
