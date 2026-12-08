import { describe, expect, it } from "vitest";
import {
  advanceLight,
  hasLightChange,
  isLit,
  parseLight,
  planAdvanceLights,
  tokenLightChanges,
} from "../light-sources";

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

  it("maps feet to grid units and only lights a lit source", () => {
    expect(tokenLightChanges(lit(), { distance: 5, units: "ft" })).toEqual({ dim: 6, bright: 0 });
    expect(tokenLightChanges(lit(), { distance: 1.5, units: "m" }).dim).toBeCloseTo(6.096, 3);
    expect(tokenLightChanges({ ...lit(), active: false }, { distance: 5, units: "ft" })).toEqual({
      dim: 0,
      bright: 0,
    });
  });
});

describe("hasLightChange", () => {
  it("matches nested and dotted light updates only", () => {
    expect(hasLightChange({ system: { light: { active: true } } })).toBe(true);
    expect(hasLightChange({ "system.light.radius": 30 })).toBe(true);
    expect(hasLightChange({ system: { cost: 1 } })).toBe(false);
    expect(hasLightChange({ system: { lighting: true } })).toBe(false);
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
