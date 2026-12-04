"use client";
import { useEffect, useState } from "react";
import { avatarSrc, isDiceAvatar, loadDiceAvatar } from "@/lib/avatars";
import { cn } from "@/lib/utils";

/**
 * Resolves an avatar key to an image URL. Generated (`dice:`) avatars load the
 * DiceBear library on first use, so it never ships in the initial bundle.
 */
export function useAvatarSrc(avatar: string | null | undefined, size: number): string {
  const [, bump] = useState(0);
  const pending = isDiceAvatar(avatar);
  useEffect(() => {
    if (!pending || !avatar) return;
    let live = true;
    void loadDiceAvatar(avatar).then(() => live && bump((n) => n + 1));
    return () => {
      live = false;
    };
  }, [avatar, pending]);
  return avatarSrc(avatar, size);
}

export function PlayerAvatar({
  avatar,
  name,
  size = 48,
  ring,
  connected,
  className,
}: {
  avatar: string | null | undefined;
  name: string;
  size?: number;
  ring?: string;
  connected?: boolean;
  className?: string;
}) {
  const src = useAvatarSrc(avatar, size);
  return (
    <span className={cn("relative inline-block shrink-0", className)} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- data URIs (DiceBear) and tiny local sprites */}
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="size-full rounded-full border-2 border-black bg-elevated object-cover"
        style={ring ? { boxShadow: `0 0 0 3px ${ring}` } : undefined}
      />
      {connected !== undefined && (
        <span
          className={cn("absolute bottom-0 right-0 size-3.5 rounded-full border-2 border-black", connected ? "bg-action" : "bg-muted")}
          aria-label={connected ? "Online" : "Offline"}
          role="img"
        />
      )}
    </span>
  );
}
