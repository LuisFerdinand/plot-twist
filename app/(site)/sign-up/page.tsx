import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpForm } from "@/components/auth/auth-form";
import { Panel, SectionLabel } from "@/components/ui/panel";

export const metadata: Metadata = { title: "Sign up" };

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <SignUpForm next={typeof sp.next === "string" ? sp.next : null} />;
}

export default function SignUpPage({ searchParams }: PageProps<"/sign-up">) {
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <SectionLabel>Hosts</SectionLabel>
      <h1 className="mt-3 font-display text-4xl font-bold">Become a host</h1>
      <p className="mt-2 text-muted">Hosts need an account. Your friends can join as guests.</p>
      <Panel className="mt-8">
        <Suspense fallback={<div className="h-72" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </Panel>
    </div>
  );
}
