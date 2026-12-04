"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label } from "@/components/ui/input";
import { signIn, signUp } from "@/lib/auth-client";

/** Only allow same-site relative redirects. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/dashboard";
  return next;
}

const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
const signUpSchema = z.object({
  name: z.string().trim().min(2, "At least 2 characters").max(20, "20 characters max"),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(8, "At least 8 characters").max(128),
});

function GoogleButton({ next }: { next: string }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((c: { google?: boolean }) => setEnabled(Boolean(c.google)))
      .catch(() => setEnabled(false));
  }, []);
  if (!enabled) return null;
  return (
    <>
      <div className="my-5 flex items-center gap-3 text-xs font-bold uppercase text-muted">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <Button type="button" variant="surface" className="w-full" onClick={() => signIn.social({ provider: "google", callbackURL: next })}>
        Continue with Google
      </Button>
    </>
  );
}

export function SignInForm({ next }: { next: string | null }) {
  const router = useRouter();
  const target = safeNext(next);
  const [error, setError] = useState<string | undefined>();
  const form = useForm<z.infer<typeof signInSchema>>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;
  return (
    <>
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit(async (v) => {
          setError(undefined);
          const res = await signIn.email({ email: v.email, password: v.password });
          if (res.error) return setError(res.error.message ?? "Couldn't sign in.");
          router.replace(target);
          router.refresh();
        })}
      >
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" {...form.register("email")} aria-invalid={Boolean(errors.email)} />
          <FieldError>{errors.email?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="current-password" {...form.register("password")} aria-invalid={Boolean(errors.password)} />
          <FieldError>{errors.password?.message}</FieldError>
        </div>
        <FieldError>{error}</FieldError>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <GoogleButton next={target} />
      <p className="mt-5 text-center text-sm text-muted">
        New here?{" "}
        <Link href={`/sign-up${next ? `?next=${encodeURIComponent(target)}` : ""}`} className="font-bold text-fg underline">
          Create a host account
        </Link>
      </p>
    </>
  );
}

export function SignUpForm({ next }: { next: string | null }) {
  const router = useRouter();
  const target = safeNext(next);
  const [error, setError] = useState<string | undefined>();
  const form = useForm<z.infer<typeof signUpSchema>>({ resolver: zodResolver(signUpSchema), defaultValues: { name: "", email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;
  return (
    <>
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit(async (v) => {
          setError(undefined);
          const res = await signUp.email({ name: v.name, email: v.email, password: v.password });
          if (res.error) return setError(res.error.message ?? "Couldn't create your account.");
          router.replace(target);
          router.refresh();
        })}
      >
        <div>
          <Label htmlFor="name">Display name</Label>
          <Input id="name" autoComplete="nickname" {...form.register("name")} aria-invalid={Boolean(errors.name)} />
          <FieldError>{errors.name?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" {...form.register("email")} aria-invalid={Boolean(errors.email)} />
          <FieldError>{errors.email?.message}</FieldError>
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} aria-invalid={Boolean(errors.password)} />
          <FieldError>{errors.password?.message}</FieldError>
        </div>
        <FieldError>{error}</FieldError>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Creating…" : "Create account"}
        </Button>
      </form>
      <GoogleButton next={target} />
      <p className="mt-5 text-center text-sm text-muted">
        Already have one?{" "}
        <Link href={`/sign-in${next ? `?next=${encodeURIComponent(target)}` : ""}`} className="font-bold text-fg underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
