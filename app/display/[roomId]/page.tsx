import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DisplayApp } from "@/components/party/display-app";

export const metadata: Metadata = { title: "Public display", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Display({ params, searchParams }: { params: Promise<{ roomId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ roomId }, sp] = await Promise.all([params, searchParams]);
  const token = typeof sp.token === "string" ? sp.token.slice(0, 100) : "";
  if (!UUID.test(roomId) || !token) notFound();
  return <DisplayApp roomId={roomId} token={token} />;
}

export default function DisplayPage({ params, searchParams }: PageProps<"/display/[roomId]">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <Display params={params} searchParams={searchParams} />
    </Suspense>
  );
}
