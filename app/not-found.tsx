import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <Image src="/assets/avatars/detective/thinking.webp" alt="" width={160} height={160} className="mx-auto size-40" preload />
        <p className="mt-4 font-mono text-7xl font-bold text-accent">404</p>
        <h1 className="mt-2 font-display text-4xl font-bold">Plot twist: this page doesn&apos;t exist.</h1>
        <p className="mt-2 text-muted">The link may be wrong, or the party already ended.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild>
            <Link href="/">Home</Link>
          </Button>
          <Button asChild variant="accent">
            <Link href="/join">Join a party</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
