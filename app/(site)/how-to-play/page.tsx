import type { Metadata } from "next";
import Link from "next/link";
import { Crown, Heart, Sparkle, Star } from "@/components/brand/doodles";
import { Button } from "@/components/ui/button";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { INTENSITY_META, INTENSITIES } from "@/lib/engine/settings";

export const metadata: Metadata = { title: "How to play" };

const steps = [
  { title: "Host creates a party", body: "Sign in, name the party, choose the vibe (intensity), timers and a playlist of games. Turn on Secret Missions to run them across the whole night.", icon: <Crown className="size-8 text-reward" /> },
  { title: "Everyone joins", body: "Share the room code, invite link or QR code. Guests pick a nickname and avatar, opt out of any topics, and accept the party rules.", icon: <Heart className="size-8 text-accent" /> },
  { title: "Play together", body: "Each game opens with a quick intro. Answers and votes happen on your own phone — anonymously where the game says so. Timers keep things moving.", icon: <Sparkle className="size-8 text-info" /> },
  { title: "Crown the night", body: "Scores carry across games. The party ends with a podium, awards earned from what actually happened, and a privacy-safe recap to share.", icon: <Star className="size-8 text-action" /> },
];

export default function HowToPlayPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <SectionLabel>How to play</SectionLabel>
      <h1 className="mt-3 font-display text-5xl font-bold">Easy to learn. Hard to forget.</h1>
      <div className="mt-10 space-y-4">
        {steps.map((s, i) => (
          <Panel key={s.title} className="flex gap-4">
            <div className="shrink-0">{s.icon}</div>
            <div>
              <h2 className="font-display text-2xl font-bold">
                {i + 1}. {s.title}
              </h2>
              <p className="mt-1 text-muted">{s.body}</p>
            </div>
          </Panel>
        ))}
      </div>
      <h2 className="mt-14 font-display text-3xl font-bold">Party atmospheres</h2>
      <p className="mt-2 text-muted">The host picks the vibe. Each player can still exclude topics for themselves.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {INTENSITIES.map((k) => (
          <div key={k} className="rounded-2xl border-2 border-line bg-surface p-4">
            <p className="font-display text-lg font-bold">
              {INTENSITY_META[k].emoji} {INTENSITY_META[k].label}
            </p>
            <p className="text-sm text-muted">{INTENSITY_META[k].blurb}</p>
          </div>
        ))}
      </div>
      <div className="mt-12 flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link href="/create-party">Create party</Link>
        </Button>
        <Button asChild size="lg" variant="surface">
          <Link href="/games">Browse games</Link>
        </Button>
      </div>
    </div>
  );
}
