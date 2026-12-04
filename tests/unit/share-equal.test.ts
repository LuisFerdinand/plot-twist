import { describe, expect, it } from "vitest";
import { shareEqual } from "@/stores/party-store";

describe("shareEqual (snapshot structural sharing)", () => {
  it("returns prev when deep-equal", () => {
    const prev = { a: 1, b: { c: [1, 2, { d: "x" }] } };
    const next = JSON.parse(JSON.stringify(prev));
    expect(shareEqual(prev, next)).toBe(prev);
  });

  it("keeps unchanged branches and replaces changed ones", () => {
    const prev = { players: [{ id: "p1", ready: false }, { id: "p2", ready: true }], party: { phase: "LOBBY" } };
    const next = { players: [{ id: "p1", ready: true }, { id: "p2", ready: true }], party: { phase: "LOBBY" } };
    const out = shareEqual(prev, next);
    expect(out).not.toBe(prev);
    expect(out).toEqual(next);
    expect(out.party).toBe(prev.party);
    expect(out.players[1]).toBe(prev.players[1]);
    expect(out.players[0]).not.toBe(prev.players[0]);
  });

  it("detects added, removed and type-changed keys", () => {
    expect(shareEqual<Record<string, unknown>>({ a: 1 }, { a: 1, b: 2 })).toEqual({ a: 1, b: 2 });
    expect(shareEqual<Record<string, unknown>>({ a: 1, b: 2 }, { a: 1 })).toEqual({ a: 1 });
    expect(shareEqual<unknown>([1], { 0: 1 })).toEqual({ 0: 1 });
    expect(shareEqual<unknown>({ a: null }, { a: 0 })).toEqual({ a: 0 });
    expect(shareEqual([1, 2], [1, 2, 3])).toEqual([1, 2, 3]);
  });
});
