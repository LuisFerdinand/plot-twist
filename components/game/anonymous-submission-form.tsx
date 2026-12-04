"use client";
import { EyeOff, Send } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Text submission with a live character counter. The anonymity note is
 * informational only — anonymity is enforced by the server.
 */
export function AnonymousSubmissionForm({
  label,
  placeholder,
  maxLength,
  minLength = 1,
  onSubmit,
  submitLabel = "Submit",
  anonymous = true,
  disabled,
  accent = "var(--pt-action)",
  children,
}: {
  label: string;
  placeholder?: string;
  maxLength: number;
  minLength?: number;
  onSubmit: (text: string) => Promise<boolean | void>;
  submitLabel?: string;
  anonymous?: boolean;
  disabled?: boolean;
  accent?: string;
  children?: React.ReactNode;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const trimmed = text.trim();
  const valid = trimmed.length >= minLength && trimmed.length <= maxLength;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        try {
          const res = await onSubmit(trimmed);
          if (res !== false) setText("");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor={id} className="block font-display text-lg font-bold">
        {label}
      </label>
      <div className="relative">
        <Textarea
          id={id}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, maxLength))}
          placeholder={placeholder}
          maxLength={maxLength}
          rows={3}
          disabled={disabled || busy}
          className="pr-16 text-lg"
          style={{ borderColor: text ? accent : undefined }}
          autoComplete="off"
        />
        <span className={cn("absolute bottom-2 right-3 font-mono text-xs", text.length > maxLength * 0.9 ? "text-danger" : "text-muted")} aria-live="polite">
          {text.length}/{maxLength}
        </span>
      </div>
      {children}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {anonymous ? (
          <p className="flex items-center gap-1.5 text-xs font-bold text-muted">
            <EyeOff className="size-4" /> Anonymous — nobody, not even the host, sees who wrote this.
          </p>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={!valid || busy || disabled}>
          <Send /> {submitLabel}
        </Button>
      </div>
    </form>
  );
}
