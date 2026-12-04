import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/auth-form";
import { Panel, SectionLabel } from "@/components/ui/panel";

export const metadata: Metadata = { title: "Sign in" };

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <SignInForm next={typeof sp.next === "string" ? sp.next : null} />;
}

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <SectionLabel>Hosts</SectionLabel>
      <h1 className="mt-3 font-display text-4xl font-bold">Welcome back, host</h1>
      <p className="mt-2 text-muted">Sign in to create and run parties.</p>
      <Panel className="mt-8">
        <Suspense fallback={<div className="h-72" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </Panel>
    </div>
  );
}
