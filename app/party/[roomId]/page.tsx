import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PartyApp } from "@/components/party/party-app";

export const metadata: Metadata = { title: "Party", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Party({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  if (!UUID.test(roomId)) notFound();
  return <PartyApp roomId={roomId} />;
}

export default function PartyPage({ params }: PageProps<"/party/[roomId]">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <Party params={params} />
    </Suspense>
  );
}
