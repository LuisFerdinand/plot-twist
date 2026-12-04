import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SectionLabel } from "@/components/ui/panel";
import { getUser } from "@/lib/server/actor";
import { CreatePartyForm } from "./create-party-form";

export const metadata: Metadata = { title: "Create a party" };

async function Gate() {
  const user = await getUser();
  if (!user) redirect("/sign-in?next=/create-party");
  return <CreatePartyForm hostName={user.name} />;
}

export default function CreatePartyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <SectionLabel>New party</SectionLabel>
      <h1 className="mt-3 font-display text-5xl font-bold">Build your party</h1>
      <p className="mt-2 text-muted">Pick the games, set the vibe, then share the code.</p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-3xl bg-surface" />}>
        <Gate />
      </Suspense>
    </div>
  );
}
