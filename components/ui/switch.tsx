"use client";
import { Switch as RadixSwitch } from "radix-ui";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: React.ComponentProps<typeof RadixSwitch.Root>) {
  return (
    <RadixSwitch.Root
      className={cn(
        "relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border-2 border-black bg-elevated transition-colors data-[state=checked]:bg-action",
        className,
      )}
      {...props}
    >
      <RadixSwitch.Thumb className="block size-6 translate-x-0.5 rounded-full border-2 border-black bg-fg transition-transform data-[state=checked]:translate-x-[26px] data-[state=checked]:bg-ink" />
    </RadixSwitch.Root>
  );
}

export function SwitchRow({ label, hint, ...props }: React.ComponentProps<typeof RadixSwitch.Root> & { label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border-2 border-line bg-elevated/60 px-4 py-3">
      <span>
        <span className="block font-display font-bold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <Switch {...props} />
    </label>
  );
}
