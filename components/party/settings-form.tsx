"use client";
import { Minus, Plus } from "lucide-react";
import { Input, Label } from "@/components/ui/input";
import { SwitchRow } from "@/components/ui/switch";
import type { RoomSettings } from "@/lib/engine/settings";
import { CONTENT_LANGUAGES, INTENSITIES, INTENSITY_META, LANGUAGE_META } from "@/lib/settings-meta";
import { cn } from "@/lib/utils";

function NumberRow({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-line bg-elevated/60 px-4 py-2.5">
      <span className="font-display font-bold">{label}</span>
      <div className="flex items-center gap-1" role="group" aria-label={label}>
        <button type="button" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} className="grid size-9 place-items-center rounded-xl border-2 border-line bg-surface disabled:opacity-40" aria-label={`Decrease ${label}`}>
          <Minus className="size-4" />
        </button>
        <span className="w-14 text-center font-mono font-bold">
          {value}
          {unit}
        </span>
        <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} className="grid size-9 place-items-center rounded-xl border-2 border-line bg-surface disabled:opacity-40" aria-label={`Increase ${label}`}>
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function SettingsForm({ value, onChange, showName = true }: { value: RoomSettings; onChange: (v: RoomSettings) => void; showName?: boolean }) {
  const set = <K extends keyof RoomSettings>(k: K, v: RoomSettings[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-5">
      {showName && (
        <div>
          <Label htmlFor="partyName">Party name</Label>
          <Input id="partyName" value={value.partyName} maxLength={40} onChange={(e) => set("partyName", e.target.value)} placeholder="Friday Night Chaos" />
        </div>
      )}
      <fieldset>
        <legend className="mb-2 font-display font-bold">Question language</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Question language">
          {CONTENT_LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={value.language === l}
              onClick={() => set("language", l)}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left font-display font-bold transition-colors",
                value.language === l ? "border-black bg-info text-ink shadow-hard-sm" : "border-line bg-elevated hover:border-muted",
              )}
            >
              <span aria-hidden>{LANGUAGE_META[l].flag}</span> {LANGUAGE_META[l].label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-display font-bold">Party vibe</legend>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
          {INTENSITIES.map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={value.intensity === i}
              onClick={() => set("intensity", i)}
              className={cn("rounded-2xl border-2 p-3 text-left transition-colors", value.intensity === i ? "border-black bg-brand text-ink shadow-hard-sm" : "border-line bg-elevated hover:border-muted")}
            >
              <span className="font-display font-bold">
                <span aria-hidden>{INTENSITY_META[i].emoji}</span> {INTENSITY_META[i].label}
              </span>
              <span className={cn("block text-xs", value.intensity === i ? "text-ink/80" : "text-muted")}>{INTENSITY_META[i].blurb}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2">
        <NumberRow label="Max players" value={value.maxPlayers} min={3} max={20} step={1} unit="" onChange={(v) => set("maxPlayers", v)} />
        <NumberRow label="Answer timer" value={value.answerSeconds} min={20} max={180} step={10} unit="s" onChange={(v) => set("answerSeconds", v)} />
        <NumberRow label="Voting timer" value={value.votingSeconds} min={10} max={90} step={5} unit="s" onChange={(v) => set("votingSeconds", v)} />
      </div>
      <div className="grid gap-2">
        <SwitchRow label="Scoring & leaderboard" hint="Points normalised so no single game dominates." checked={value.scoringEnabled} onCheckedChange={(v) => set("scoringEnabled", v)} />
        <SwitchRow label="Secret missions all night" hint="Everyone gets a covert mission that runs across every game." checked={value.secretMissionOverlay} onCheckedChange={(v) => set("secretMissionOverlay", v)} />
        {value.secretMissionOverlay && (
          <SwitchRow label="Witness verification" hint="Another player confirms each mission. Off = honour system." checked={value.missionVerification === "peer"} onCheckedChange={(v) => set("missionVerification", v ? "peer" : "honor")} />
        )}
        <SwitchRow label="Sound effects" checked={value.soundEffects} onCheckedChange={(v) => set("soundEffects", v)} />
        <SwitchRow label="Invite link only" hint="Room code alone won't let people in." checked={value.inviteOnly} onCheckedChange={(v) => set("inviteOnly", v)} />
        <SwitchRow label="Public display (TV mode)" hint="A read-only screen that shows public game state." checked={value.publicDisplay} onCheckedChange={(v) => set("publicDisplay", v)} />
      </div>
    </div>
  );
}
