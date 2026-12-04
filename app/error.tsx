"use client";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <Image src="/assets/avatars/chaos-host/facepalm.webp" alt="" width={160} height={160} className="mx-auto size-40" />
        <h1 className="mt-4 font-display text-4xl font-bold">Well, that wasn&apos;t supposed to happen.</h1>
        <p className="mt-2 text-muted">Something went wrong on our side. Your party is safe — try again.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={() => retry()}>Try again</Button>
          <Button asChild variant="surface">
            <Link href="/">Home</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
