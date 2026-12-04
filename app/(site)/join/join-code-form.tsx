"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/input";

const ALPHABET = /[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g;

export function JoinCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | undefined>();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length !== 6) return setError("Room codes are 6 characters.");
        router.push(`/join/${code}`);
      }}
    >
      <label htmlFor="code" className="sr-only">
        Room code
      </label>
      <input
        id="code"
        value={code}
        onChange={(e) => {
          setError(undefined);
          setCode(e.target.value.toUpperCase().replace(ALPHABET, "").slice(0, 6));
        }}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        placeholder="ABC123"
        className="h-20 w-full rounded-3xl border-[3px] border-black bg-fg text-center font-mono text-4xl font-bold uppercase tracking-[0.4em] text-ink shadow-hard outline-none placeholder:text-ink/25 focus-visible:ring-4 focus-visible:ring-action"
        aria-describedby="code-hint"
      />
      <p id="code-hint" className="text-center text-sm text-muted">
        Ask the host for the 6-character code, or scan their QR code.
      </p>
      <FieldError>{error}</FieldError>
      <Button type="submit" size="lg" className="w-full" disabled={code.length !== 6}>
        Find party
      </Button>
    </form>
  );
}
