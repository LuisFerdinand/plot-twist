import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestJoinFlow } from "./guest-join-flow";

export const metadata: Metadata = { title: "Join the party", robots: { index: false } };

async function Flow({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  const isInvite = sp.invite === "1";
  const value = decodeURIComponent(code).slice(0, 100);
  return <GuestJoinFlow code={isInvite ? null : value} inviteToken={isInvite ? value : null} />;
}

export default function JoinCodePage({ params, searchParams }: PageProps<"/join/[code]">) {
  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-surface" />}>
        <Flow params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
