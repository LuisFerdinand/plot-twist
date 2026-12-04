/**
 * Typed realtime events. Payloads are deliberately tiny and public-safe:
 * clients treat an event as a signal and refetch their authorised snapshot.
 * Private data is never sent over a channel.
 */
export const REALTIME_EVENTS = [
  "PLAYER_JOINED",
  "PLAYER_LEFT",
  "PLAYER_RECONNECTED",
  "PLAYER_READY",
  "HOST_CHANGED",
  "ROOM_UPDATED",
  "PARTY_STARTED",
  "GAME_STARTED",
  "PHASE_CHANGED",
  "SUBMISSION_PROGRESS",
  "WHEEL_STARTED",
  "PLAYER_SELECTED",
  "QUESTION_REVEALED",
  "VOTING_STARTED",
  "VOTING_COMPLETED",
  "RESULT_REVEALED",
  "SCORE_UPDATED",
  "ROUND_COMPLETED",
  "GAME_COMPLETED",
  "PARTY_COMPLETED",
  "REACTION",
  "PRIVATE_UPDATED",
  "STATE_CHANGED",
] as const;

export type RealtimeEventName = (typeof REALTIME_EVENTS)[number];

export interface RealtimeMessage {
  /** Unique event id for de-duplication. */
  id: string;
  name: RealtimeEventName;
  /** Party state version after this event (0 for lobby-only events). */
  version: number;
  /** Server epoch ms. */
  at: number;
  data?: Record<string, string | number | boolean | null | string[]>;
}

export const channels = {
  room: (roomId: string) => `room:${roomId}`,
  player: (roomId: string, memberId: string) => `player:${roomId}:${memberId}`,
  host: (roomId: string) => `host:${roomId}`,
};
