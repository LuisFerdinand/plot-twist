"use client";
import Image from "next/image";
import { m, useReducedMotion } from "motion/react";
import { AWARDS, type AwardKey } from "@/lib/awards-meta";
import { PlayerAvatar } from "./player-avatar";

export function PartyAwardCard({ awardKey, player, index = 0 }: { awardKey: AwardKey; player: { nickname: string; avatar: string } | null; index?: number }) {
  const reduce = useReducedMotion();
  const a = AWARDS[awardKey];
  return (
    <m.div
      className="flex items-center gap-3 rounded-3xl border-2 border-black bg-elevated p-3 shadow-hard"
      initial={reduce ? false : { scale: 0.8, opacity: 0, rotate: -3 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ delay: reduce ? 0 : 0.2 + index * 0.12, type: "spring", stiffness: 200, damping: 15 }}
    >
      <Image src={a.badge} alt="" width={72} height={72} className="size-16 shrink-0 object-contain sm:size-[72px]" />
      <div className="min-w-0 flex-1">
        <p className="font-display text-lg font-bold text-reward">{a.title}</p>
        <p className="text-xs text-muted">{a.description}</p>
        {player && (
          <p className="mt-1.5 flex items-center gap-2 font-display font-bold">
            <PlayerAvatar avatar={player.avatar} name="" size={24} /> {player.nickname}
          </p>
        )}
      </div>
    </m.div>
  );
}
