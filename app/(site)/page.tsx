import Image from "next/image";
import Link from "next/link";
import { EyeOff, QrCode, ShieldCheck, Sparkles, Tv, Users } from "lucide-react";
import { Bolt, Crown, Floating, Heart, QuestionMark, Sparkle, Squiggle, Star } from "@/components/brand/doodles";
import { GameCard } from "@/components/game/game-card";
import { Button } from "@/components/ui/button";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { GAME_ORDER } from "@/lib/games/meta";

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden border-b-2 border-line">
        <Image src="/assets/backgrounds/landing.webp" alt="" fill preload sizes="100vw" className="object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-b from-bg/30 via-bg/70 to-bg" />
        <div className="pt-halftone absolute inset-0 opacity-40" />
        <Floating className="left-[6%] top-24 hidden text-reward sm:block" rotate={-12}>
          <Crown className="size-14" />
        </Floating>
        <Floating className="right-[8%] top-20 text-action" rotate={14} delay={1.2}>
          <Bolt className="size-10 sm:size-14" />
        </Floating>
        <Floating className="left-[12%] bottom-40 hidden text-accent md:block" delay={0.6}>
          <Heart className="size-10" />
        </Floating>
        <Floating className="right-[14%] bottom-48 hidden text-info md:block" rotate={10} delay={2}>
          <QuestionMark className="size-12" />
        </Floating>

        <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 pb-6 pt-14 text-center sm:pt-20">
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border-2 border-black bg-reward px-4 py-1.5 font-display text-xs font-bold uppercase tracking-widest text-ink shadow-hard-sm">
            <Sparkles className="size-4" /> A multiplayer party game
          </span>
          <h1 className="font-display text-5xl font-bold leading-[0.95] tracking-tight sm:text-7xl lg:text-8xl">
            Good friends.
            <br />
            <span className="text-action">Bad decisions.</span>
            <br />
            <span className="relative inline-block text-accent">
              Unexpected twists.
              <Squiggle className="absolute -bottom-3 left-0 h-4 w-full text-brand sm:-bottom-4" />
            </span>
          </h1>
          <p className="mt-8 max-w-xl text-lg text-muted sm:text-xl">
            Create a private room, share a code, and play six anonymous party games in one continuous session — on the couch or on a call.
          </p>
          <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:flex-row">
            <Button asChild size="xl" variant="action" className="flex-1">
              <Link href="/create-party">Create party</Link>
            </Button>
            <Button asChild size="xl" variant="accent" className="flex-1">
              <Link href="/join">Join party</Link>
            </Button>
          </div>
          <p className="mt-3 text-sm text-muted">Hosts sign in. Friends join as guests — no account needed.</p>
        </div>
        <div className="relative mx-auto max-w-6xl px-2">
          <Image
            src="/assets/brand/characters-hero.webp"
            alt="The six Plot Twist characters: the Chaos Host, the Secret-Keeper, the Hype Friend, the Trickster, the Detective Friend and the Wildcard"
            width={1448}
            height={406}
            sizes="(max-width: 1200px) 100vw, 1152px"
            className="h-auto w-full"
            preload
          />
        </div>
      </section>

      {/* Marquee */}
      <div className="overflow-hidden border-b-2 border-black bg-action py-3 text-ink" aria-hidden>
        <div className="flex w-max animate-marquee gap-10 font-display text-xl font-bold uppercase">
          {Array.from({ length: 2 }).map((_, k) => (
            <div key={k} className="flex gap-10">
              {["Truth or Dare", "Most Likely To", "Who Said That?", "Finish the Sentence", "The Impostor", "Secret Mission"].map((t) => (
                <span key={t} className="flex items-center gap-10">
                  {t} <Star className="size-6 text-ink" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <SectionLabel>How it works</SectionLabel>
        <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">Party in three steps</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            { icon: <Users />, title: "Create a room", body: "Pick your games, the vibe and the timers. You get a room code, invite link and QR code.", color: "var(--pt-action)" },
            { icon: <QrCode />, title: "Friends hop in", body: "They scan or type the code, choose a nickname and avatar. No sign-up, no app install.", color: "var(--pt-accent)" },
            { icon: <Sparkle />, title: "Play the playlist", body: "Games flow one after another with shared scores, secret missions and end-of-party awards.", color: "var(--pt-info)" },
          ].map((s, i) => (
            <Panel key={s.title} className="relative overflow-hidden">
              <span className="absolute -right-2 -top-6 font-display text-[7rem] font-bold leading-none text-white/5">{i + 1}</span>
              <span className="grid size-12 place-items-center rounded-2xl border-2 border-black text-ink [&_svg]:size-6" style={{ background: s.color }}>
                {s.icon}
              </span>
              <h3 className="mt-4 font-display text-2xl font-bold">{s.title}</h3>
              <p className="mt-2 text-muted">{s.body}</p>
            </Panel>
          ))}
        </div>
      </section>

      {/* Games */}
      <section className="pt-halftone border-y-2 border-line py-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <SectionLabel>First release</SectionLabel>
              <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">Six games. One party.</h2>
            </div>
            <Button asChild variant="surface">
              <Link href="/games">See all rules</Link>
            </Button>
          </div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {GAME_ORDER.map((g) => (
              <Link key={g} href={`/games#${g}`} className="block rounded-3xl">
                <GameCard type={g} />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="grid gap-5 md:grid-cols-3">
          <Panel accent="var(--pt-brand)">
            <EyeOff className="size-7 text-brand" />
            <h3 className="mt-3 font-display text-xl font-bold">Anonymous for real</h3>
            <p className="mt-2 text-muted">Anonymity is enforced by the server, not just hidden in the UI. Not even the host can see who wrote what.</p>
          </Panel>
          <Panel accent="var(--pt-action)">
            <ShieldCheck className="size-7 text-action" />
            <h3 className="mt-3 font-display text-xl font-bold">Safety skip, always</h3>
            <p className="mt-2 text-muted">Opt out of topics you don&apos;t want, pick a party vibe, and skip any card for free. Zero penalties.</p>
          </Panel>
          <Panel accent="var(--pt-info)">
            <Tv className="size-7 text-info" />
            <h3 className="mt-3 font-display text-xl font-bold">Couch or call</h3>
            <p className="mt-2 text-muted">Everyone plays on their phone. Cast the public display to a TV for in-person parties.</p>
          </Panel>
        </div>
        <div className="mt-16 flex flex-col items-center text-center">
          <h2 className="font-display text-4xl font-bold sm:text-5xl">Ready for a twist?</h2>
          <div className="mt-6 flex w-full max-w-md flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="flex-1">
              <Link href="/create-party">Create party</Link>
            </Button>
            <Button asChild size="lg" variant="accent" className="flex-1">
              <Link href="/join">Join with a code</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
