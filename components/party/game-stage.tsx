"use client";
import { GameHeader } from "@/components/game/game-header";
import type { FtsPrivateView, FtsPublicView } from "@/lib/games/finish-the-sentence";
import type { ImpPrivateView, ImpPublicView } from "@/lib/games/impostor";
import type { MltPrivateView, MltPublicView } from "@/lib/games/most-likely-to";
import type { SmPublicView } from "@/lib/games/secret-mission";
import type { TodPrivateView, TodPublicView } from "@/lib/games/truth-or-dare";
import type { WstPrivateView, WstPublicView } from "@/lib/games/who-said-that";
import type { GamePrivateView, GamePublicView } from "@/lib/games/registry";
import { FinishTheSentenceView } from "./games/finish-the-sentence-view";
import { ImpostorView } from "./games/impostor-view";
import { MostLikelyToView } from "./games/most-likely-to-view";
import { SecretMissionView } from "./games/secret-mission-view";
import { TruthOrDareView } from "./games/truth-or-dare-view";
import { WhoSaidThatView } from "./games/who-said-that-view";
import { useSnapshot } from "./use-party";

const PHASE_LABEL: Record<string, string> = {
  SUBMISSION: "Write",
  SELECTION: "Spin",
  CHOICE: "Choose",
  PICK: "Pick a card",
  JURY: "Jury vote",
  ANSWERING: "Answer",
  ACTIVE_ROUND: "On the spot",
  RESULT_REVEAL: "Reveal",
  VOTING: "Vote",
  GUESSING: "Guess",
  ROLE_REVEAL: "Roles",
  CLUES: "Clues",
  IMPOSTOR_GUESS: "Last chance",
  ACTIVE: "Mission live",
};

const STEPS: Record<string, string[]> = {
  "most-likely-to": ["VOTING", "RESULT_REVEAL"],
  "who-said-that": ["SUBMISSION", "GUESSING", "RESULT_REVEAL"],
  "finish-the-sentence": ["ANSWERING", "VOTING", "RESULT_REVEAL"],
  impostor: ["ROLE_REVEAL", "CLUES", "VOTING", "RESULT_REVEAL"],
  "secret-mission": ["ACTIVE", "RESULT_REVEAL"],
};

/** Renders the current game's public view plus the viewer's private view. */
export function GameView({ pub, priv }: { pub: GamePublicView; priv: GamePrivateView | null }) {
  switch (pub.type) {
    case "truth-or-dare":
      return <TruthOrDareView pub={pub as TodPublicView} priv={priv as TodPrivateView | null} />;
    case "most-likely-to":
      return <MostLikelyToView pub={pub as MltPublicView} priv={priv as MltPrivateView | null} />;
    case "who-said-that":
      return <WhoSaidThatView pub={pub as WstPublicView} priv={priv as WstPrivateView | null} />;
    case "finish-the-sentence":
      return <FinishTheSentenceView pub={pub as FtsPublicView} priv={priv as FtsPrivateView | null} />;
    case "impostor":
      return <ImpostorView pub={pub as ImpPublicView} priv={priv as ImpPrivateView | null} />;
    case "secret-mission":
      return <SecretMissionView pub={pub as SmPublicView} />;
  }
}

export function GameStage() {
  const snap = useSnapshot();
  const party = snap.party!;
  const pub = party.game;
  if (!pub) return null;
  const priv = snap.private?.game && snap.private.game.type === pub.type ? snap.private.game : null;
  const steps = STEPS[pub.type];
  const stepIndex = steps ? Math.max(0, steps.indexOf(pub.phase === "IMPOSTOR_GUESS" ? "VOTING" : pub.phase)) : undefined;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="sticky top-16 z-20">
        <GameHeader
          type={pub.type}
          round={pub.round}
          totalRounds={pub.totalRounds}
          phaseLabel={PHASE_LABEL[pub.phase] ?? pub.phase}
          deadline={party.deadline}
          paused={party.paused}
          steps={steps?.map((s) => PHASE_LABEL[s] ?? s)}
          stepIndex={stepIndex}
        />
      </div>
      {/* key forces fresh local state (inputs, toggles) per phase/round */}
      <div key={`${pub.type}:${pub.round}:${pub.phase}`}>
        <GameView pub={pub} priv={priv} />
      </div>
    </div>
  );
}
