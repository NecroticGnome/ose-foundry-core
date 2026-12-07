import { describe, expect, it } from "vitest";
import {
  modifierChanges,
  modifierEffectData,
  modifierEffects,
  modifierPaths,
  parseModifier,
  parseModifiers,
  planModifierSync,
} from "../situational-modifiers";

describe("modifierPaths", () => {
  it("uses the same roll paths as the tweak migration", () => {
    const paths = modifierPaths();
    expect(paths.melee).toBe("system.thac0.mod.melee");
    expect(paths.ac).toBe("system.ac.mod");
    expect(paths.initiative).toBe("system.initiative.mod");
    expect(paths).not.toHaveProperty("xp");
  });
});

describe("parseModifier", () => {
  it("normalizes a valid entry", () => {
    expect(parseModifier({ id: "In The Dark", label: "In the dark", target: "MELEE", value: "-4" })).toEqual({
      id: "in_the_dark",
      label: "In the dark",
      target: "melee",
      value: -4,
    });
  });

  it("rejects unusable entries", () => {
    expect(parseModifier(null)).toBeNull();
    expect(parseModifier({ label: "No id", target: "melee", value: 1 })).toBeNull();
    expect(parseModifier({ id: "bad!", label: "Bad", target: "melee", value: 1 })).toBeNull();
    expect(parseModifier({ id: "bad", label: "Bad", target: "other", value: 1 })).toBeNull();
    expect(parseModifier({ id: "bad", label: "Bad", target: "melee", value: "x" })).toBeNull();
  });
});

describe("parseModifiers", () => {
  it("keeps valid entries in order and drops the rest", () => {
    const parsed = parseModifiers([
      { id: "one", label: "One", target: "melee", value: 2 },
      { id: "bad", label: "Bad", target: "other", value: 2 },
      { id: "two", label: "Two", target: "ac", value: -1 },
    ]);
    expect(parsed.map((m) => m.id)).toEqual(["one", "two"]);
  });

  it("returns an empty list for non-arrays", () => {
    expect(parseModifiers({ id: "one" })).toEqual([]);
  });
});

describe("modifierChanges", () => {
  it("adds to one existing roll path", () => {
    expect(modifierChanges({ id: "dark", label: "Dark", target: "melee", value: -4 })).toEqual([
      { key: "system.thac0.mod.melee", mode: 2, value: -4 },
    ]);
  });

  it("keeps descending and ascending AC in step", () => {
    expect(modifierChanges({ id: "cover", label: "Cover", target: "ac", value: 2 })).toEqual([
      { key: "system.ac.mod", mode: 2, value: 2 },
      { key: "system.aac.mod", mode: 2, value: 2 },
    ]);
  });

  it("returns no changes for an unknown target", () => {
    expect(modifierChanges({ id: "x", label: "X", target: "nope" as never, value: 1 })).toEqual([]);
  });
});

describe("modifierEffectData", () => {
  it("names and flags the effect for replacement", () => {
    const modifier = { id: "dark", label: "Dark", target: "melee" as const, value: -4 };
    expect(modifierEffectData(modifier)).toMatchObject({
      name: "Dark",
      flags: { ose: { situationalModifier: "dark" } },
      changes: [{ key: "system.thac0.mod.melee", mode: 2, value: -4 }],
    });
  });
});

describe("modifierEffects", () => {
  it("finds only effects with the named modifier flag", () => {
    const dark = { flags: { ose: { situationalModifier: "dark" } } };
    const actor = { effects: [dark, { flags: { ose: { situationalModifier: "cover" } } }, {}] };
    expect(modifierEffects(actor, "dark")).toEqual([dark]);
    expect(modifierEffects({}, "dark")).toEqual([]);
  });
});

describe("planModifierSync", () => {
  const modifier = { id: "dark", label: "Dark", target: "melee" as const, value: -4 };

  it("creates an effect once and does not duplicate it", () => {
    const actor = { effects: [] };
    const plan = planModifierSync(actor, modifier, true);
    expect(plan.create).toHaveLength(1);
    expect(plan.deleteIds).toEqual([]);
    expect(
      planModifierSync({ effects: [{ flags: { ose: { situationalModifier: "dark" } }, id: "e1" }] }, modifier, true),
    ).toEqual({
      create: [],
      deleteIds: [],
    });
  });

  it("plans removal of only the named modifier effects", () => {
    const actor = {
      effects: [
        { id: "e1", flags: { ose: { situationalModifier: "dark" } } },
        { id: "e2", flags: { ose: { situationalModifier: "cover" } } },
      ],
    };
    expect(planModifierSync(actor, modifier, false)).toEqual({ create: [], deleteIds: ["e1"] });
  });
});
