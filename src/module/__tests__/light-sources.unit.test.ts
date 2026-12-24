import { describe, expect, it } from "vitest";
import {
  advanceLight,
  isLit,
  largestLitLight,
  parseLight,
  planAdvanceLights,
  startingRemaining,
  tokenLightChanges,
} from "../light-sources";

const light = (overrides: Record<string, unknown> = {}) => ({
  enabled: true,
  active: true,
  turns: 5,
  remaining: 5,
  radius: 30,
  usedUpWhenBurntOut: false,
  ...overrides,
});
const lit = (remaining = 5) => parseLight(light({ remaining }));

describe("parseLight", () => {
  it("defaults missing or invalid data to an unlit source", () => {
    expect(parseLight(null)).toEqual({
      enabled: false,
      active: false,
      turns: 0,
      remaining: 0,
      radius: 0,
      usedUpWhenBurntOut: false,
    });
    expect(
      parseLight({
        enabled: true,
        active: true,
        turns: "x",
        remaining: -2,
        radius: "30",
        usedUpWhenBurntOut: true,
      }),
    ).toEqual({
      enabled: true,
      active: true,
      turns: 0,
      remaining: 0,
      radius: 30,
      usedUpWhenBurntOut: true,
    });
  });
});

describe("isLit and tokenLightChanges", () => {
  it("is lit only while enabled, active, fuelled, and with a radius", () => {
    expect(isLit(lit())).toBe(true);
    expect(isLit(lit(0))).toBe(false);
    expect(isLit(parseLight(light({ enabled: false })))).toBe(false);
    expect(isLit(parseLight(light({ active: false })))).toBe(false);
    expect(isLit(parseLight(light({ radius: 0 })))).toBe(false);
  });

  it("keeps feet independent of grid distance and converts metres by unit only", () => {
    expect(tokenLightChanges(lit(), { units: "ft" })).toEqual({ dim: 30, bright: 0 });
    expect(tokenLightChanges(lit(), { units: "m" }).dim).toBeCloseTo(30 / 3.280839895, 3);
    expect(tokenLightChanges(lit(0), { units: "ft" })).toEqual({
      dim: 0,
      bright: 0,
    });
    expect(tokenLightChanges(parseLight(light({ enabled: false })), { units: "ft" })).toEqual({
      dim: 0,
      bright: 0,
    });
  });
});

describe("startingRemaining", () => {
  it("fills remaining from turns when a source with no fuel is lit", () => {
    expect(startingRemaining(6, 0)).toBe(6);
    expect(startingRemaining(6, 4)).toBe(4);
    expect(startingRemaining(0, 0)).toBe(0);
    expect(startingRemaining(Number.NaN, Number.NaN)).toBe(0);
  });
});

describe("largestLitLight", () => {
  it("picks the widest radius among lit items", () => {
    const torch = { system: { light: light({ radius: 30 }) } };
    const lantern = { system: { light: light({ radius: 60 }) } };
    const candle = { system: { light: light({ radius: 10 }) } };

    expect(largestLitLight([torch, lantern, candle])?.radius).toBe(60);
    expect(largestLitLight([lantern, torch])?.radius).toBe(60);
  });

  it("ignores unlit or disabled items and returns null when nothing is lit", () => {
    const off = { system: { light: light({ active: false, radius: 90 }) } };
    const disabled = { system: { light: light({ enabled: false, radius: 120 }) } };
    const spent = { system: { light: light({ remaining: 0, radius: 150 }) } };

    expect(largestLitLight([off, disabled, spent])).toBeNull();
    expect(largestLitLight([])).toBeNull();
  });

  it("keeps the first item on a radius tie", () => {
    const first = { id: "a", system: { light: light({ radius: 30 }) } };
    const second = { id: "b", system: { light: light({ radius: 30 }) } };

    expect(largestLitLight([first, second])).toBeDefined();
    expect(largestLitLight([first, second])?.radius).toBe(30);
  });
});

describe("advanceLight", () => {
  it("uses one turn of fuel", () => {
    expect(advanceLight(lit())).toEqual({
      enabled: true,
      active: true,
      turns: 5,
      remaining: 4,
      radius: 30,
      usedUpWhenBurntOut: false,
    });
  });

  it("goes dark at zero and stays there", () => {
    expect(advanceLight(lit(1))).toEqual({
      enabled: true,
      active: false,
      turns: 5,
      remaining: 0,
      radius: 30,
      usedUpWhenBurntOut: false,
    });
    expect(advanceLight({ ...lit(0), active: false })).toEqual({ ...lit(0), active: false });
  });

  it("does not advance a disabled source", () => {
    expect(advanceLight(parseLight(light({ enabled: false })))).toEqual(parseLight(light({ enabled: false })));
  });
});

describe("planAdvanceLights", () => {
  it("updates only active light items and reports those that went out", () => {
    const items = [
      { id: "torch", system: { light: light({ remaining: 1 }) } },
      { id: "lamp", system: { light: light({ remaining: 3 }) } },
      {
        id: "unused",
        system: { light: light({ enabled: false, active: false, turns: 0, remaining: 0, radius: 0 }) },
      },
      { id: "old" },
    ];
    const plan = planAdvanceLights(items);
    expect(plan.updates.map((u) => u._id)).toEqual(["torch", "lamp"]);
    expect(plan.updates[0]?.["system.light"].active).toBe(false);
    expect(plan.updates[1]?.["system.light"].active).toBe(true);
    expect(plan.extinguished).toEqual(["torch"]);
    expect(plan.updates.some((u) => "system.quantity.value" in u)).toBe(false);
  });

  it("leaves quantity alone when used up when burnt out is off", () => {
    const items = [
      {
        id: "lantern",
        system: { light: light({ remaining: 1 }), quantity: { value: 3 } },
      },
    ];
    const plan = planAdvanceLights(items);
    expect(plan.updates[0]).toEqual({
      _id: "lantern",
      "system.light": {
        enabled: true,
        active: false,
        turns: 5,
        remaining: 0,
        radius: 30,
        usedUpWhenBurntOut: false,
      },
    });
  });

  it("lowers a stack by one and resets turns while another torch remains", () => {
    const items = [
      {
        id: "torch",
        system: {
          light: light({ remaining: 1, usedUpWhenBurntOut: true }),
          quantity: { value: 2 },
        },
      },
    ];
    const plan = planAdvanceLights(items);

    expect(plan.extinguished).toEqual(["torch"]);
    expect(plan.updates[0]).toEqual({
      _id: "torch",
      "system.light": {
        enabled: true,
        active: false,
        turns: 5,
        remaining: 5,
        radius: 30,
        usedUpWhenBurntOut: true,
      },
      "system.quantity.value": 1,
    });
  });

  it("wears the last torch out completely", () => {
    const items = [
      {
        id: "torch",
        system: {
          light: light({ remaining: 1, usedUpWhenBurntOut: true }),
          quantity: { value: 1 },
        },
      },
    ];
    const plan = planAdvanceLights(items);

    expect(plan.updates[0]?.["system.quantity.value"]).toBe(0);
    expect(plan.updates[0]?.["system.light"]).toMatchObject({ active: false, remaining: 0 });
  });
});
