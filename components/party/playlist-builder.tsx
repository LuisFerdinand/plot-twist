"use client";
import Image from "next/image";
import { ArrowDown, ArrowUp, Minus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ACCENT_VAR, GAME_META, GAME_ORDER, TOD_VARIATION_META } from "@/lib/games/meta";
import type { GameType } from "@/lib/engine/types";

export interface PlaylistDraftItem {
  key: string;
  gameType: GameType;
  rounds: number;
  config: Record<string, unknown>;
}

const TOD_VARIATION_KEYS = ["classic", "double", "everyone", "karma", "pick", "jury"] as const;

export function defaultConfig(type: GameType): Record<string, unknown> {
  switch (type) {
    case "truth-or-dare":
      return { truthsPerPlayer: 2, daresPerPlayer: 1, selection: "balanced", variations: [...TOD_VARIATION_KEYS] };
    case "most-likely-to":
      return { allowSelfVote: true };
    case "finish-the-sentence":
      return { revealAuthors: false };
    case "impostor":
      return { categoryHint: true };
    case "secret-mission":
      return { minutes: 6 };
    default:
      return {};
  }
}

let counter = 0;
export function newItem(type: GameType): PlaylistDraftItem {
  const meta = GAME_META[type];
  return { key: `${type}-${Date.now()}-${counter++}`, gameType: type, rounds: type === "secret-mission" ? 1 : Math.min(meta.defaultRounds, 6), config: defaultConfig(type) };
}

export function toPlaylistInput(items: PlaylistDraftItem[]) {
  return items.map((i) => ({ gameType: i.gameType, rounds: i.rounds, config: { ...i.config, rounds: i.rounds } }));
}

export function estimateTotal(items: PlaylistDraftItem[]) {
  return items.reduce((n, i) => n + Math.max(2, Math.round(GAME_META[i.gameType].minutesPerRound * i.rounds + 1)), 0);
}

function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" className="grid size-9 place-items-center rounded-xl border-2 border-line bg-surface disabled:opacity-40" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Decrease ${label}`}>
        <Minus className="size-4" />
      </button>
      <span className="w-8 text-center font-mono font-bold" aria-live="polite">
        {value}
      </span>
      <button type="button" className="grid size-9 place-items-center rounded-xl border-2 border-line bg-surface disabled:opacity-40" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Increase ${label}`}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}

export function PlaylistBuilder({ items, onChange }: { items: PlaylistDraftItem[]; onChange: (items: PlaylistDraftItem[]) => void }) {
  const update = (key: string, patch: Partial<PlaylistDraftItem>) => onChange(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const setConfig = (key: string, patch: Record<string, unknown>) => onChange(items.map((i) => (i.key === key ? { ...i, config: { ...i.config, ...patch } } : i)));
  const move = (idx: number, dir: -1 | 1) => {
    const next = [...items];
    const [it] = next.splice(idx, 1);
    next.splice(idx + dir, 0, it);
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {GAME_ORDER.map((t) => {
          const meta = GAME_META[t];
          return (
            <button
              key={t}
              type="button"
              onClick={() => items.length < 12 && onChange([...items, newItem(t)])}
              disabled={items.length >= 12}
              className="group flex items-center gap-2 rounded-2xl border-2 border-line bg-elevated p-2 text-left transition-colors hover:border-[var(--a)] disabled:opacity-50"
              style={{ ["--a" as string]: ACCENT_VAR[meta.accent] }}
              aria-label={`Add ${meta.name}`}
            >
              <Image src={meta.cover} alt="" width={40} height={40} className="size-10 rounded-xl border-2 border-black object-cover" />
              <span className="min-w-0 flex-1 truncate font-display text-sm font-bold">{meta.shortName}</span>
              <Plus className="size-4 shrink-0 text-muted group-hover:text-fg" />
            </button>
          );
        })}
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-line p-6 text-center text-muted">Tap a game above to add it to your playlist.</p>
      ) : (
        <ol className="space-y-2">
          {items.map((item, idx) => {
            const meta = GAME_META[item.gameType];
            const accent = ACCENT_VAR[meta.accent];
            const cfg = item.config;
            return (
              <li key={item.key} className="rounded-2xl border-2 bg-surface p-3" style={{ borderColor: accent }}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="grid size-8 place-items-center rounded-full border-2 border-black font-mono text-sm font-bold text-ink" style={{ background: accent }}>
                    {idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 font-display font-bold">{meta.name}</span>
                  {item.gameType !== "secret-mission" && <Stepper label="rounds" value={item.rounds} min={1} max={meta.maxRounds} onChange={(v) => update(item.key, { rounds: v })} />}
                  <div className="flex gap-1">
                    <Button type="button" variant="ghost" size="icon" onClick={() => move(idx, -1)} disabled={idx === 0} aria-label="Move up">
                      <ArrowUp />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" onClick={() => move(idx, 1)} disabled={idx === items.length - 1} aria-label="Move down">
                      <ArrowDown />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" onClick={() => onChange(items.filter((i) => i.key !== item.key))} aria-label={`Remove ${meta.name}`}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                <div className="mt-2 space-y-2 text-sm">
                  {item.gameType === "truth-or-dare" && (
                    <>
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                        <span className="flex items-center gap-2">
                          Truths each <Stepper label="truths per player" value={Number(cfg.truthsPerPlayer ?? 2)} min={0} max={5} onChange={(v) => setConfig(item.key, { truthsPerPlayer: v })} />
                        </span>
                        <span className="flex items-center gap-2">
                          Dares each <Stepper label="dares per player" value={Number(cfg.daresPerPlayer ?? 1)} min={0} max={5} onChange={(v) => setConfig(item.key, { daresPerPlayer: v })} />
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5" aria-label="Round variations">
                        {TOD_VARIATION_KEYS.map((v) => {
                          const list = (cfg.variations as string[]) ?? [];
                          const on = list.includes(v);
                          const label = v === "karma" ? "Karma" : TOD_VARIATION_META[v].name;
                          return (
                            <button
                              key={v}
                              type="button"
                              aria-pressed={on}
                              onClick={() => {
                                const next = on ? list.filter((x) => x !== v) : [...list, v];
                                if (next.length) setConfig(item.key, { variations: next });
                              }}
                              className={on ? "rounded-full border-2 border-black bg-game-tod px-2.5 py-1 text-xs font-bold text-ink" : "rounded-full border-2 border-line px-2.5 py-1 text-xs font-bold text-muted"}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  {item.gameType === "most-likely-to" && (
                    <label className="flex items-center justify-between gap-3">
                      Allow voting for yourself <Switch checked={Boolean(cfg.allowSelfVote)} onCheckedChange={(v) => setConfig(item.key, { allowSelfVote: v })} />
                    </label>
                  )}
                  {item.gameType === "finish-the-sentence" && (
                    <label className="flex items-center justify-between gap-3">
                      Reveal who wrote each answer <Switch checked={Boolean(cfg.revealAuthors)} onCheckedChange={(v) => setConfig(item.key, { revealAuthors: v })} />
                    </label>
                  )}
                  {item.gameType === "impostor" && (
                    <label className="flex items-center justify-between gap-3">
                      Give the impostor a category hint <Switch checked={Boolean(cfg.categoryHint)} onCheckedChange={(v) => setConfig(item.key, { categoryHint: v })} />
                    </label>
                  )}
                  {item.gameType === "secret-mission" && (
                    <span className="flex items-center gap-2">
                      Minutes <Stepper label="mission minutes" value={Number(cfg.minutes ?? 6)} min={2} max={30} onChange={(v) => setConfig(item.key, { minutes: v })} />
                    </span>
                  )}
                  {meta.identityNotice && <p className="text-xs text-info">{meta.identityNotice}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** Rebuilds an editable draft from the server playlist. */
export function draftFromPlaylist(list: { id: string; gameType: GameType; rounds: number; config: Record<string, unknown> }[]): PlaylistDraftItem[] {
  return list.map((p) => ({ key: p.id, gameType: p.gameType, rounds: p.rounds, config: { ...defaultConfig(p.gameType), ...p.config } }));
}
