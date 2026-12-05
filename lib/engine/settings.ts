import { z } from "zod";

import { CONTENT_LANGUAGES, INTENSITIES } from "../settings-meta";

export * from "../settings-meta";

export const roomSettingsSchema = z.object({
  v: z.literal(1).default(1),
  partyName: z.string().trim().min(2).max(40),
  maxPlayers: z.number().int().min(3).max(20).default(12),
  answerSeconds: z.number().int().min(20).max(180).default(60),
  votingSeconds: z.number().int().min(10).max(90).default(30),
  intensity: z.enum(INTENSITIES).default("fun"),
  /** Language of the questions, missions and words this party draws. */
  language: z.enum(CONTENT_LANGUAGES).default("en"),
  scoringEnabled: z.boolean().default(true),
  secretMissionOverlay: z.boolean().default(false),
  missionVerification: z.enum(["honor", "peer"]).default("peer"),
  soundEffects: z.boolean().default(true),
  autoAdvance: z.boolean().default(true),
  inviteOnly: z.boolean().default(false),
  publicDisplay: z.boolean().default(false),
});
export type RoomSettings = z.infer<typeof roomSettingsSchema>;

export function defaultRoomSettings(partyName = "Party Night"): RoomSettings {
  return roomSettingsSchema.parse({ partyName });
}
