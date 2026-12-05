import type { GameMeta, GameType } from "@/lib/engine/types";

/** Static, client-safe game metadata (no engine code). */
export const GAME_META: Record<GameType, GameMeta> = {
  "truth-or-dare": {
    name: "Anonymous Truth or Dare",
    shortName: "Truth or Dare",
    tagline: "Real questions. Bolder dares. All anonymous.",
    description:
      "Everyone secretly writes truths and dares into a shared pool. The wheel picks who plays, the pool picks the card — nobody knows who wrote what.",
    minPlayers: 2,
    maxPlayers: 20,
    accent: "tod",
    cover: "/assets/games/anonymous-truth-or-dare.webp",
    minutesPerRound: 1.5,
    defaultRounds: 8,
    maxRounds: 30,
    howToPlay: [
      "Write a few truths and dares. They go into an anonymous pool.",
      "The wheel picks a player, the pool picks a card.",
      "Watch for special rounds: Double Trouble, Everyone Answers, Pick Your Poison and The Jury.",
      "Not comfortable? You get one free safety skip per game. No penalties, ever.",
    ],
    anonymous: true,
    competitive: false,
  },
  "most-likely-to": {
    name: "Most Likely To",
    shortName: "Most Likely To",
    tagline: "Guess who's most likely to…?",
    description:
      "A statement appears. Everyone privately votes for the friend who fits it best. Only the totals are revealed.",
    minPlayers: 3,
    maxPlayers: 20,
    accent: "mlt",
    cover: "/assets/games/most-likely-to.webp",
    minutesPerRound: 0.75,
    defaultRounds: 8,
    maxRounds: 25,
    howToPlay: [
      "Read the statement.",
      "Secretly vote for the player it fits best.",
      "Totals are revealed — individual votes never are.",
    ],
    anonymous: true,
    competitive: false,
  },
  "who-said-that": {
    name: "Who Said That?",
    shortName: "Who Said That?",
    tagline: "Can you guess who said it?",
    description:
      "Everyone submits a funny confession or unusual fact. Guess who wrote each one — the author is revealed after every round.",
    minPlayers: 3,
    maxPlayers: 20,
    accent: "wst",
    cover: "/assets/games/who-said-that.webp",
    minutesPerRound: 1,
    defaultRounds: 6,
    maxRounds: 20,
    howToPlay: [
      "Submit one funny confession, hot take or weird fact about yourself.",
      "Each round reveals one — guess who wrote it.",
      "Authors ARE revealed after each round. You can withdraw yours before the reveal.",
      "Correct guesses earn points. Guessing yourself earns nothing.",
    ],
    identityNotice:
      "Heads up: in Who Said That? your name WILL be revealed next to your submission at the end of its round.",
    anonymous: false,
    competitive: true,
  },
  "finish-the-sentence": {
    name: "Finish the Sentence",
    shortName: "Finish the Sentence",
    tagline: "Pick it up and make it hilarious.",
    description:
      "Complete the prompt with your funniest answer. Everyone votes anonymously for their favourite. Votes become points.",
    minPlayers: 3,
    maxPlayers: 20,
    accent: "fts",
    cover: "/assets/games/finish-the-sentence.webp",
    minutesPerRound: 1.5,
    defaultRounds: 5,
    maxRounds: 20,
    howToPlay: [
      "Finish the sentence with your funniest answer.",
      "Vote for your favourite — you can't vote for your own.",
      "Every vote earns points; the top answer earns a bonus.",
      "The host decides before the game whether authors are revealed.",
    ],
    anonymous: true,
    competitive: true,
  },
  impostor: {
    name: "The Impostor",
    shortName: "The Impostor",
    tagline: "Someone's not playing for real…",
    description:
      "Everyone gets the secret word — except the impostor. Give clues, find the faker, and vote them out before they blend in.",
    minPlayers: 3,
    maxPlayers: 20,
    accent: "imp",
    cover: "/assets/games/the-impostor.webp",
    minutesPerRound: 3,
    defaultRounds: 3,
    maxRounds: 10,
    howToPlay: [
      "Check your secret role. Crew sees the word; the impostor doesn't.",
      "Everyone gives one clue — out loud or in the app.",
      "Discuss, then vote for who you think is faking.",
      "Caught impostors get one last chance to guess the word.",
    ],
    anonymous: false,
    competitive: true,
  },
  "secret-mission": {
    name: "Secret Mission",
    shortName: "Secret Mission",
    tagline: "Complete your hidden mission without getting caught!",
    description:
      "Everyone gets a harmless secret mission. Pull it off without anyone noticing, then get a friend to verify it. Can also run quietly across the whole party.",
    minPlayers: 2,
    maxPlayers: 20,
    accent: "sm",
    cover: "/assets/games/secret-mission.webp",
    minutesPerRound: 6,
    defaultRounds: 1,
    maxRounds: 1,
    howToPlay: [
      "Open your mission privately. Don't let anyone see it.",
      "Pull it off naturally during the party.",
      "Claim it and pick a friend to verify — they won't see the mission unless you allow it.",
      "Unsuitable mission? Replace or decline it, no questions asked.",
    ],
    anonymous: false,
    competitive: true,
  },
};

export const GAME_ORDER: GameType[] = [
  "truth-or-dare",
  "most-likely-to",
  "who-said-that",
  "finish-the-sentence",
  "impostor",
  "secret-mission",
];

export const ACCENT_VAR: Record<GameMeta["accent"], string> = {
  tod: "var(--pt-game-tod)",
  mlt: "var(--pt-game-mlt)",
  wst: "var(--pt-game-wst)",
  fts: "var(--pt-game-fts)",
  imp: "var(--pt-game-imp)",
  sm: "var(--pt-game-sm)",
};

/** Truth or Dare round variations as players see them (Karma is presented as Classic). */
export const TOD_VARIATION_META: Record<"classic" | "double" | "everyone" | "pick" | "jury", { name: string; blurb: string }> = {
  classic: { name: "Classic Mystery", blurb: "The wheel picks a player. Truth or dare?" },
  double: { name: "Double Trouble", blurb: "Two players, one card. Both take it on." },
  everyone: { name: "Everyone Answers", blurb: "Everyone answers privately. Answers are revealed anonymously." },
  pick: { name: "Pick Your Poison", blurb: "Three hidden cards. Choose wisely." },
  jury: { name: "The Jury", blurb: "The room secretly votes who gets this card." },
};
