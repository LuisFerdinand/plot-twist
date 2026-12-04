/** Client-safe award metadata. The engine re-exports it from lib/engine/awards.ts. */
export const AWARDS = {
  "party-mvp": { title: "Party MVP", description: "Highest score of the night.", badge: "/assets/badges/party-mvp.webp" },
  detective: { title: "The Detective", description: "Most correct guesses — authors and impostors alike.", badge: "/assets/badges/detective.webp" },
  comedian: { title: "Comedian", description: "Most winning answers in Finish the Sentence.", badge: "/assets/badges/chaos-agent.webp" },
  "master-of-disguise": { title: "Master of Disguise", description: "Got away with it as the impostor.", badge: "/assets/badges/master-of-disguise.webp" },
  "secret-agent": { title: "Secret Agent", description: "Most secret missions verified.", badge: "/assets/badges/secret-keeper.webp" },
  "creative-genius": { title: "Creative Genius", description: "Most votes earned for creative answers.", badge: "/assets/badges/creative-genius.webp" },
  "team-player": { title: "Team Player", description: "Showed up for every vote, clue and question.", badge: "/assets/badges/social-butterfly.webp" },
} as const;

export type AwardKey = keyof typeof AWARDS;
