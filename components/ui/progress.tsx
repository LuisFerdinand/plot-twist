import { cn } from "@/lib/utils";

export function Progress({ value, max = 100, className, color = "var(--pt-action)", label }: { value: number; max?: number; className?: string; color?: string; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
      className={cn("h-4 w-full overflow-hidden rounded-full border-2 border-black bg-elevated", className)}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${pct}%`, background: `repeating-linear-gradient(-45deg, ${color}, ${color} 8px, color-mix(in oklab, ${color} 80%, black) 8px, color-mix(in oklab, ${color} 80%, black) 16px)` }}
      />
    </div>
  );
}
