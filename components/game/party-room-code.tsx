"use client";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function PartyRoomCode({ code, className, size = "md" }: { code: string; className?: string; size?: "md" | "lg" }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Room code copied");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Couldn't copy — long-press the code instead.");
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className={cn(
        "group inline-flex items-center gap-3 rounded-2xl border-2 border-black bg-reward px-4 py-2 text-ink shadow-hard transition-transform hover:-translate-y-0.5",
        className,
      )}
      aria-label={`Room code ${code.split("").join(" ")}. Copy to clipboard`}
    >
      <span className="flex flex-col items-start leading-none">
        <span className="font-display text-[10px] font-bold uppercase tracking-[0.2em] opacity-70">Room code</span>
        <span className={cn("font-mono font-bold tracking-[0.25em]", size === "lg" ? "text-4xl sm:text-5xl" : "text-2xl")}>{code}</span>
      </span>
      {copied ? <Check className="size-5" /> : <Copy className="size-5 opacity-70 group-hover:opacity-100" />}
    </button>
  );
}
