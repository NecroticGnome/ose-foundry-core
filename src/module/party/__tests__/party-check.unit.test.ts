import { describe, expect, it } from "vitest";
import { evaluatePartyCheck, parsePartyCheck, targetFor } from "../party-check";

const actors = [
  {
    id: "a",
    name: "Hero",
    system: { exploration: { ld: 2 }, scores: { str: { value: 15 } }, saves: { death: { value: 15 } } },
  },
  {
    id: "b",
    name: "Orc",
    system: { exploration: { ld: 5 }, scores: { str: { value: 9 } }, saves: { death: { value: 11 } } },
  },
  { id: "c", name: "No data", system: {} },
];

describe("parsePartyCheck", () => {
  it("reads a combined source and sets below for checks", () => {
    expect(parsePartyCheck({ label: "Listen", formula: "1d6", source: "exploration:ld" })).toEqual({
      label: "Listen",
      formula: "1d6",
      mode: "below",
      source: { type: "exploration", key: "ld" },
    });
  });

  it("uses at-or-above for saves", () => {
    expect(parsePartyCheck({ label: "Save", formula: "1d20", source: "save:death" })?.mode).toBe("above");
  });

  it("rejects bad formulas and empty sources", () => {
    expect(parsePartyCheck({ label: "x", formula: "2d6+", source: "exploration:ld" })).toBeNull();
    expect(parsePartyCheck({ label: "x", formula: "1d6", source: "exploration:" })).toBeNull();
    expect(parsePartyCheck(null)).toBeNull();
  });
});

describe("targetFor", () => {
  it("reads stored targets only", () => {
    expect(targetFor(actors[0] as (typeof actors)[number], { type: "exploration", key: "ld" })).toBe(2);
    expect(targetFor(actors[0] as (typeof actors)[number], { type: "score", key: "str" })).toBe(15);
    expect(targetFor(actors[0] as (typeof actors)[number], { type: "save", key: "death" })).toBe(15);
    expect(targetFor(actors[2] as (typeof actors)[number], { type: "exploration", key: "ld" })).toBeNull();
  });
});

describe("evaluatePartyCheck", () => {
  const check = parsePartyCheck({ label: "Listen", formula: "1d6", source: "exploration:ld" }) as ReturnType<
    typeof parsePartyCheck
  >;

  it("uses one die result against every actor target", () => {
    expect(evaluatePartyCheck(2, actors, check)).toEqual([
      { actorId: "a", name: "Hero", target: 2, success: true },
      { actorId: "b", name: "Orc", target: 5, success: true },
      { actorId: "c", name: "No data", target: null, success: null },
    ]);
  });

  it("reverses the comparison for saves", () => {
    const save = parsePartyCheck({ label: "Save", formula: "1d20", source: "save:death" }) as ReturnType<
      typeof parsePartyCheck
    >;
    expect(evaluatePartyCheck(12, actors, save).map((r) => r.success)).toEqual([false, true, null]);
  });
});
