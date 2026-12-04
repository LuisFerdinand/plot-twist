import type { Metadata } from "next";
import { Panel, SectionLabel } from "@/components/ui/panel";

export const metadata: Metadata = { title: "Privacy & community rules" };

export default function RulesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <SectionLabel>Privacy &amp; community rules</SectionLabel>
      <h1 className="mt-3 font-display text-5xl font-bold">Play fair. Stay kind.</h1>

      <Panel className="mt-8" accent="var(--pt-action)">
        <h2 className="font-display text-2xl font-bold">Party rules</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-muted">
          <li>No harassment, hate, threats or targeting anyone.</li>
          <li>No dangerous, illegal or harmful dares. Nobody should get hurt.</li>
          <li>No sexual content involving minors — ever. Spicy mode is for adults and stays suggestive, not explicit.</li>
          <li>Nobody is forced to disclose anything. Every player gets a free safety skip, with no penalty.</li>
          <li>Respect opt-outs. If someone skips, move on.</li>
          <li>Hosts can remove players and lock the room. Anyone can report a card or answer.</li>
        </ul>
      </Panel>

      <Panel className="mt-5" accent="var(--pt-brand)">
        <h2 className="font-display text-2xl font-bold">How anonymity works</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-muted">
          <li>In anonymous modes, authorship is never sent to other players or the host — it is enforced on the server, not just hidden in the interface.</li>
          <li>Submissions are shuffled server-side; order and timing are never revealed.</li>
          <li>Votes are private. Only totals are shown.</li>
          <li>
            Anonymity is between participants. It can&apos;t protect you from being recognised by your writing style or what you say, and authorised
            operators of the service could technically access stored data while it is retained.
          </li>
          <li>
            <strong className="text-fg">Who Said That?</strong> is not anonymous: you explicitly agree that your name is revealed with your submission.
          </li>
        </ul>
      </Panel>

      <Panel className="mt-5" accent="var(--pt-info)">
        <h2 className="font-display text-2xl font-bold">Data &amp; retention</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-muted">
          <li>Guests are identified by a random, httpOnly session cookie. We store only a hash of it. Guest sessions expire after 30 days.</li>
          <li>Rooms expire after 12–24 hours. Private submissions, votes and secret roles are deleted 7 days after a room closes.</li>
          <li>Private confessions are never written to analytics or error logs.</li>
          <li>Party recaps contain only nicknames, scores, awards, and missions their owners chose to share.</li>
          <li>Registered users can update or remove their profile photo at any time.</li>
        </ul>
      </Panel>
    </div>
  );
}
