"use client";
import { Music, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { SwitchRow } from "@/components/ui/switch";

type Props = {
  music: { enabled: boolean; volume: number; setEnabled(on: boolean): void; setVolume(v: number): void };
  sfx: { muted: boolean; toggleMute(): void; roomEnabled: boolean };
  className?: string;
};

/** Header button + dialog for this device's music and sound-effect settings. */
export function SoundMenu({ music, sfx, className }: Props) {
  const sfxOn = sfx.roomEnabled && !sfx.muted;
  const Icon = music.enabled ? Music : sfxOn ? Volume2 : VolumeX;
  const label = music.enabled || sfxOn ? "Sound settings" : "Sound settings (all sound off)";
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} className={className}>
          <Icon />
        </Button>
      </DialogTrigger>
      <DialogContent title="Sound" description="These settings are saved on this device only.">
        <div className="grid gap-3">
          <SwitchRow label="Music" hint="Original background tracks that follow the game." checked={music.enabled} onCheckedChange={music.setEnabled} />
          <label className="flex items-center gap-3 rounded-2xl border-2 border-line bg-elevated/60 px-4 py-3">
            <span className="w-28 shrink-0 font-display font-bold">Music volume</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(music.volume * 100)}
              onChange={(e) => music.setVolume(Number(e.target.value) / 100)}
              disabled={!music.enabled}
              className="h-11 w-full cursor-pointer accent-[var(--pt-action)] disabled:cursor-not-allowed disabled:opacity-40"
              aria-valuetext={`${Math.round(music.volume * 100)}%`}
            />
          </label>
          <SwitchRow
            label="Sound effects"
            hint={sfx.roomEnabled ? "Taps, ticks and reveals." : "The host turned sound effects off for this party."}
            checked={sfxOn}
            disabled={!sfx.roomEnabled}
            onCheckedChange={sfx.toggleMute}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
