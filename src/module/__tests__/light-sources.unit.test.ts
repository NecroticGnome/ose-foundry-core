import { describe, expect, it } from "vitest";
import {
  advanceLight,
  hasLightChange,
  hasLightSourceData,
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

  it("keeps feet independent of grid distance and converts metres by unit only", () => {
    expect(tokenLightChanges(lit(), { units: "ft" })).toEqual({ dim: 30, bright: 0 });
    expect(tokenLightChanges(lit(), { units: "m" }).dim).toBeCloseTo(30 / 3.280839895, 3);
    expect(tokenLightChanges({ ...lit(), active: false }, { units: "ft" })).toEqual({
      dim: 0,
      bright: 0,
    });
  });
});

describe("hasLightSourceData", () => {
  it("distinguishes a configured light from blank item defaults", () => {
    expect(hasLightSourceData({ active: false, turns: 0, remaining: 0, radius: 0 })).toBe(false);
    expect(hasLightSourceData(undefined)).toBe(false);
    expect(hasLightSourceData({ active: true, turns: 0, remaining: 0, radius: 0 })).toBe(true);
    expect(hasLightSourceData({ active: false, turns: 6, remaining: 6, radius: 30 })).toBe(true);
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
