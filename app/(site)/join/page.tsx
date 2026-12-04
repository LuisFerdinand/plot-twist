import type { Metadata } from "next";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { JoinCodeForm } from "./join-code-form";

export const metadata: Metadata = { title: "Join a party" };

export default function JoinPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <SectionLabel>Join</SectionLabel>
      <h1 className="mt-3 font-display text-5xl font-bold">Got a code?</h1>
      <p className="mt-2 text-muted">No account needed. Pick a nickname and you&apos;re in.</p>
      <Panel className="mt-8">
        <JoinCodeForm />
      </Panel>
    </div>
  );
}
