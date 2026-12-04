export const REACTIONS = ["heart", "crown", "dice", "question", "exclaim", "sparkle", "party-popper", "fire", "thumbs-up"] as const;
export type Reaction = (typeof REACTIONS)[number];
