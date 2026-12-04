import { describe, expect, it } from "vitest";
import { musicMood } from "@/lib/audio/music-mood";
import { renderTrack } from "@/lib/audio/music-synth";
import { planSpin, rotationAt, segmentAt, spinEase, spinSeed } from "@/lib/wheel-spin";

describe("wheel spin choreography", () => {
  it("always lands on the server's target segment, for every size and seed", () => {
    for (let n = 1; n <= 20; n++) {
      for (let target = 0; target < n; target++) {
        for (const startAt of [0, 1, 1_733_000_000_123, 1_733_000_004_567, 9_999_999_999_999]) {
          const plan = planSpin(n, target, 7000, spinSeed(startAt));
          expect(segmentAt(plan, rotationAt(plan, 7000))).toBe(target);
          expect(segmentAt(plan, rotationAt(plan, 99_999))).toBe(target);
        }
      }
    }
  });

  it("is deterministic: the same server data gives the same rotation on every client", () => {
    const a = planSpin(6, 2, 7000, spinSeed(1_733_000_000_123));
    const b = planSpin(6, 2, 7000, spinSeed(1_733_000_000_123));
    for (const t of [-100, 0, 200, 600, 3000, 6900, 7000]) expect(rotationAt(a, t)).toBe(rotationAt(b, t));
  });

  it("winds up backwards, then only moves forward and slows to a creep", () => {
    const plan = planSpin(6, 4, 7000, 0.3);
    expect(rotationAt(plan, 0)).toBe(0);
    expect(rotationAt(plan, plan.windupMs)).toBeCloseTo(-plan.windupDeg);
    let prev = -Infinity;
    for (let t = plan.windupMs; t <= 7000; t += 16) {
      const r = rotationAt(plan, t);
      expect(r).toBeGreaterThanOrEqual(prev);
      prev = r;
    }
    // The last second covers well under a full slice: the suspenseful creep.
    expect(rotationAt(plan, 7000) - rotationAt(plan, 6000)).toBeLessThan(plan.slice);
    expect(rotationAt(plan, 7000) - rotationAt(plan, 6000)).toBeGreaterThan(0);
  });

  it("eases from 0 to 1", () => {
    expect(spinEase(0)).toBe(0);
    expect(spinEase(1)).toBeCloseTo(1, 10);
    expect(spinEase(0.5)).toBeGreaterThan(0.5);
  });
});

describe("music", () => {
  it("picks a mood from public party state", () => {
    expect(musicMood(null).track).toBe("lobby");
    expect(musicMood({ phase: "GAME_INTRO", index: 0 }).track).toBe("game");
    expect(musicMood({ phase: "IN_GAME", index: 0, game: { phase: "SUBMISSION" } }).track).toBe("game");
    expect(musicMood({ phase: "IN_GAME", index: 0, game: { phase: "SELECTION" } }).track).toBe("tense");
    expect(musicMood({ phase: "IN_GAME", index: 0, game: { phase: "VOTING" } }).track).toBe("tense");
    expect(musicMood({ phase: "IN_GAME", index: 0, paused: true, game: { phase: "VOTING" } }).track).toBe("lobby");
    expect(musicMood({ phase: "GAME_RESULTS", index: 0 })).toMatchObject({ track: "lobby", results: true });
    expect(musicMood({ phase: "PARTY_COMPLETE", index: 2 }).results).toBe(true);
  });

  it("renders every track as clean, deterministic audio", () => {
    for (const name of ["lobby", "game", "tense", "victory"] as const) {
      const a = renderTrack(name);
      expect(a.samples.length).toBeGreaterThan(a.sampleRate * 3);
      expect(a.loop).toBe(name !== "victory");
      let peak = 0;
      for (const v of a.samples) {
        expect(Number.isFinite(v)).toBe(true);
        peak = Math.max(peak, Math.abs(v));
      }
      expect(peak).toBeGreaterThan(0.3);
      expect(peak).toBeLessThanOrEqual(1);
      expect(renderTrack(name).samples.slice(0, 2000)).toEqual(a.samples.slice(0, 2000));
    }
  });
});
