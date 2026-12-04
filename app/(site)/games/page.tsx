import type { Metadata } from "next";
import Link from "next/link";
import { GameCard } from "@/components/game/game-card";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/panel";
import { ACCENT_VAR, GAME_META, GAME_ORDER } from "@/lib/games/meta";
import { TOD_VARIATION_META } from "@/lib/games/truth-or-dare";

export const metadata: Metadata = { title: "Game catalogue" };

export default function GamesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <SectionLabel>Game catalogue</SectionLabel>
      <h1 className="mt-3 font-display text-5xl font-bold">The games</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">Mix any of these into your party playlist. Scores, secret missions and awards carry across the whole night.</p>
      <div className="mt-12 space-y-16">
        {GAME_ORDER.map((type) => {
          const meta = GAME_META[type];
          const accent = ACCENT_VAR[meta.accent];
          return (
            <section key={type} id={type} className="grid scroll-mt-24 items-start gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <GameCard type={type} compact />
              <div>
                <h2 className="font-display text-4xl font-bold" style={{ color: accent }}>
                  {meta.name}
                </h2>
                <p className="mt-1 font-display text-lg font-bold">{meta.tagline}</p>
                <p className="mt-3 text-muted">{meta.description}</p>
                <ol className="mt-5 space-y-2">
                  {meta.howToPlay.map((step, i) => (
                    <li key={step} className="flex gap-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-black font-display text-sm font-bold text-ink" style={{ background: accent }}>
                        {i + 1}
                      </span>
                      <span className="pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
                {type === "truth-or-dare" && (
                  <div className="mt-5 grid gap-2 sm:grid-cols-2">
                    {Object.entries(TOD_VARIATION_META).map(([k, v]) => (
                      <div key={k} className="rounded-2xl border-2 border-line bg-surface p-3">
                        <p className="font-display font-bold">{v.name}</p>
                        <p className="text-sm text-muted">{v.blurb}</p>
                      </div>
                    ))}
                  </div>
                )}
                {meta.identityNotice && <p className="mt-4 rounded-2xl border-2 border-info/60 bg-info/10 p-3 text-sm">{meta.identityNotice}</p>}
                <p className="mt-4 text-sm font-bold text-muted">
                  {meta.minPlayers}–{meta.maxPlayers} players · {meta.competitive ? "Scored" : "Just for fun — no points"}
                </p>
              </div>
            </section>
          );
        })}
      </div>
      <div className="mt-16 text-center">
        <Button asChild size="xl">
          <Link href="/create-party">Build a playlist</Link>
        </Button>
      </div>
    </div>
  );
}
