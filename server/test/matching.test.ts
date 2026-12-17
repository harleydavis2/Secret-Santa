import { describe, expect, it } from "vitest";
import { hasCompleteMatching } from "../src/services/matching.js";

const P = (id: string, own: string | null = null) => ({ id, ownGiftId: own });

describe("hasCompleteMatching", () => {
  it("returns true when nobody remains", () => {
    expect(hasCompleteMatching([], ["g1"])).toBe(true);
  });

  it("returns false when fewer gifts than participants", () => {
    expect(hasCompleteMatching([P("a"), P("b"), P("c")], ["g1", "g2"])).toBe(false);
  });

  it("returns true for a simple two-person swap", () => {
    expect(hasCompleteMatching([P("a", "g1"), P("b", "g2")], ["g1", "g2"])).toBe(true);
  });

  it("returns false when a participant is left with only their own gift", () => {
    // c owns g3; with g3 the only remaining gift for c, no valid match exists
    expect(hasCompleteMatching([P("c", "g3")], ["g3"])).toBe(false);
  });

  it("detects the dead-end: P4 would be left with its own gift", () => {
    // P3 owns g3, P4 owns g4; remaining gifts are g1 and g4.
    // P3 can take g1 or g4, P4 can only take g1 → complete matching exists.
    expect(
      hasCompleteMatching([P("p3", "g3"), P("p4", "g4")], ["g1", "g4"])
    ).toBe(true);
  });

  it("detects impossibility after a bad hypothetical choice", () => {
    // If P3 took g1, P4 would face only g4 (its own) → impossible.
    expect(hasCompleteMatching([P("p4", "g4")], ["g4"])).toBe(false);
  });

  it("handles a larger derangement feasibility check", () => {
    const participants = Array.from({ length: 50 }, (_, i) => P(`p${i}`, `g${i}`));
    const gifts = Array.from({ length: 50 }, (_, i) => `g${i}`);
    expect(hasCompleteMatching(participants, gifts)).toBe(true);
  });
});
