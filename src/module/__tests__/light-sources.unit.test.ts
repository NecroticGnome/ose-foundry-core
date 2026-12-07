import { describe, expect, it } from "vitest";
import { advanceLight, isLit, parseLight, planAdvanceLights, tokenLightChanges } from "../light-sources";

const lit = (remaining = 5) => ({ active: true, turns: 5, remaining, radius: 30 });

describe("parseLight", () => {
  it("defaults missing or invalid data to an unlit source", () => {
    expect(parseLight(null)).toEqual({ active: false, turns: 0, remaining: 0, radius: 0 });
    expect(parseLight({ active: true, turns: "x", remaining: -2, radius: "30" })).toEqual({
      active: true,
      turns: 0,
      remaining: 0,
      radius: 30,
    });
  });
});

describe("isLit and tokenLightChanges", () => {
  it("is lit only while active, fuelled, and with a radius", () => {
    expect(isLit(lit())).toBe(true);
    expect(isLit({ ...lit(), active: false })).toBe(false);
    expect(isLit({ ...lit(0), remaining: 0 })).toBe(false);
    expect(isLit({ ...lit(), radius: 0 })).toBe(false);
  });

  it("maps only a lit source to a positive token light radius", () => {
    expect(tokenLightChanges(lit())).toEqual({ dim: 30, bright: 0 });
    expect(tokenLightChanges({ ...lit(), active: false })).toEqual({ dim: 0, bright: 0 });
  });
});

describe("advanceLight", () => {
  it("uses one turn of fuel", () => {
    expect(advanceLight(lit())).toEqual({ active: true, turns: 5, remaining: 4, radius: 30 });
  });

  it("goes dark at zero and stays there", () => {
    expect(advanceLight(lit(1))).toEqual({ active: false, turns: 5, remaining: 0, radius: 30 });
    expect(advanceLight({ ...lit(0), active: false })).toEqual({ ...lit(0), active: false });
  });
});

describe("planAdvanceLights", () => {
  it("updates only active light items and reports those that went out", () => {
    const items = [
      { id: "torch", system: { light: lit(1) } },
      { id: "lamp", system: { light: lit(3) } },
      { id: "unused", system: { light: { active: false, turns: 0, remaining: 0, radius: 0 } } },
      { id: "old" },
    ];
    const plan = planAdvanceLights(items);
    expect(plan.updates.map((u) => u._id)).toEqual(["torch", "lamp"]);
    expect(plan.updates[0]?.["system.light"].active).toBe(false);
    expect(plan.extinguished).toEqual(["torch"]);
  });
});
