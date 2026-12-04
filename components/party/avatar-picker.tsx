"use client";
import { Dices } from "lucide-react";
import { useState } from "react";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { Button } from "@/components/ui/button";
import { CHARACTERS, EXPRESSIONS, type CharacterId } from "@/lib/avatars";
import { cn } from "@/lib/utils";

function randomSeed() {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => n.toString(36)).join("").slice(0, 12);
}

/** Pick a Plot Twist character + expression, or roll a generated avatar. */
export function AvatarPicker({ value, onChange, extra }: { value: string; onChange: (v: string) => void; extra?: React.ReactNode }) {
  const [char, setChar] = useState<CharacterId>(() => {
    const parts = value.split(":");
    return value.startsWith("char:") && CHARACTERS.some((c) => c.id === parts[1]) ? (parts[1] as CharacterId) : CHARACTERS[0].id;
  });
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <PlayerAvatar avatar={value} name="Your avatar" size={88} />
        <div className="flex flex-col gap-2">
          <Button type="button" variant="surface" size="sm" onClick={() => onChange(`dice:${randomSeed()}`)}>
            <Dices /> Random avatar
          </Button>
          {extra}
        </div>
      </div>
      <div role="radiogroup" aria-label="Character" className="grid grid-cols-6 gap-2">
        {CHARACTERS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={char === c.id}
            aria-label={c.name}
            onClick={() => {
              setChar(c.id);
              const expr = value.startsWith(`char:${c.id}:`) ? value.split(":")[2] : "laughing";
              onChange(`char:${c.id}:${expr}`);
            }}
            className={cn("rounded-2xl border-2 p-0.5", char === c.id ? "border-action" : "border-transparent")}
          >
            <PlayerAvatar avatar={`char:${c.id}:laughing`} name="" size={44} className="!size-full" />
          </button>
        ))}
      </div>
      <div role="radiogroup" aria-label="Expression" className="grid grid-cols-5 gap-2">
        {EXPRESSIONS.map((e) => {
          const key = `char:${char}:${e}`;
          return (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={value === key}
              aria-label={e.replace("-", " ")}
              onClick={() => onChange(key)}
              className={cn("rounded-2xl border-2 p-0.5", value === key ? "border-action" : "border-transparent")}
            >
              <PlayerAvatar avatar={key} name="" size={48} className="!size-full" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
