"use client";
import { ToggleChip } from "@/components/ui/chip";
import { SENSITIVE_CATEGORIES } from "@/lib/settings-meta";

export function ExclusionPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="font-display font-bold">Skip these topics for me</legend>
      <p className="mb-2 text-xs text-muted">Private. Cards in these categories won&apos;t be given to you.</p>
      <div className="flex flex-wrap gap-2">
        {SENSITIVE_CATEGORIES.map((c) => {
          const on = value.includes(c.id);
          return (
            <ToggleChip key={c.id} active={on} onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])} className="min-h-9 px-3 py-1 text-xs">
              {c.label}
            </ToggleChip>
          );
        })}
      </div>
    </fieldset>
  );
}
