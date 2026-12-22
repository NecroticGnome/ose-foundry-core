import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applySituationalModifier,
  modifierChanges,
  modifierEffectData,
  modifierEffects,
  modifierPaths,
  parseModifier,
  parseModifiers,
  planModifierSync,
  registerSituationalModifiers,
  TARGETS,
} from "../situational-modifiers";

const globals = globalThis as typeof globalThis & {
  game: { release?: { generation: number }; settings: { register?: (...args: unknown[]) => unknown } };
};
const originalRelease = globals.game.release;
afterEach(() => {
  globals.game.release = originalRelease;
});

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

  it("preserves camel-case damage targets", () => {
    expect(parseModifier({ id: "keen", label: "Keen", target: "meleeDamage", value: 1 })).toMatchObject({
      target: "meleeDamage",
    });
  });

  it("rejects unusable entries", () => {
    expect(parseModifier(null)).toBeNull();
    expect(parseModifier({ label: "No id", target: "melee", value: 1 })).toBeNull();
    expect(parseModifier({ id: "bad!", label: "Bad", target: "melee", value: 1 })).toBeNull();
    expect(parseModifier({ id: "bad", label: "Bad", target: "other", value: 1 })).toBeNull();
    expect(parseModifier({ id: "bad", label: "Bad", target: "xp", value: 1 })).toBeNull();
    expect(parseModifier({ id: "bad", label: "Bad", target: "toString", value: 1 })).toBeNull();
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
      { key: "system.thac0.mod.melee", type: "add", value: -4 },
    ]);
  });

  it("changes AC once, since the system mirrors it to ascending AC", () => {
    expect(modifierChanges({ id: "cover", label: "Cover", target: "ac", value: 2 })).toEqual([
      { key: "system.ac.mod", type: "add", value: 2 },
    ]);
  });

  it("returns no changes for an unknown target", () => {
    expect(modifierChanges({ id: "x", label: "X", target: "nope" as never, value: 1 })).toEqual([]);
  });
});

describe("modifierEffectData", () => {
  const modifier = { id: "dark", label: "Dark", target: "melee" as const, value: -4 };

  it("names and flags the effect for replacement", () => {
    globals.game.release = { generation: 14 };
    expect(modifierEffectData(modifier)).toEqual({
      name: "Dark",
      img: "icons/svg/aura.svg",
      system: { changes: [{ key: "system.thac0.mod.melee", type: "add", value: -4 }] },
      flags: { ose: { situationalModifier: "dark" } },
    });
  });

  it("uses the v13 change shape on older games", () => {
    globals.game.release = { generation: 13 };
    expect(modifierEffectData(modifier)).toMatchObject({
      changes: [{ key: "system.thac0.mod.melee", mode: 2, value: "-4" }],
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
    const actor = { type: "character", effects: [] };
    globals.game.release = { generation: 14 };
    const plan = planModifierSync(actor, modifier, true);
    expect(plan.create).toHaveLength(1);
    expect(plan.deleteIds).toEqual([]);
    expect(
      planModifierSync(
        { type: "character", effects: [{ flags: { ose: { situationalModifier: "dark" } }, id: "e1" }] },
        modifier,
        true,
      ),
    ).toEqual({
      create: [],
      deleteIds: [],
    });
  });

  it("plans removal of only the named modifier effects", () => {
    const actor = {
      type: "character",
      effects: [
        { id: "e1", flags: { ose: { situationalModifier: "dark" } } },
        { id: "e2", flags: { ose: { situationalModifier: "cover" } } },
      ],
    };
    expect(planModifierSync(actor, modifier, false)).toEqual({ create: [], deleteIds: ["e1"] });
  });
});

describe("actor-driven application", () => {
  const melee = { id: "dark", label: "Dark", target: "melee" as const, value: -4 };
  const initiative = { id: "quick", label: "Quick", target: "initiative" as const, value: 1 };

  it("does not create effects for targets the actor cannot use", async () => {
    const create = vi.fn(async () => []);
    const actor = { type: "monster", effects: [], createEmbeddedDocuments: create };
    expect(await applySituationalModifier(actor, melee, true)).toEqual({ created: 0, deleted: 0 });
    expect(create).not.toHaveBeenCalled();
  });

  it("uses the actor type to build effects for valid targets", async () => {
    globals.game.release = { generation: 14 };
    const create = vi.fn(async () => []);
    const actor = { type: "monster", effects: [], createEmbeddedDocuments: create };
    expect(await applySituationalModifier(actor, initiative, true)).toEqual({ created: 1, deleted: 0 });
    expect(create).toHaveBeenCalledWith("ActiveEffect", [
      expect.objectContaining({ system: { changes: [{ key: "system.initiative.mod", type: "add", value: 1 }] } }),
    ]);
  });
});

describe("registerSituationalModifiers", () => {
  it("registers a hidden setting with an explicit modifier schema", () => {
    const register = vi.fn();
    const original = globals.game.settings.register;
    globals.game.settings.register = register;
    try {
      registerSituationalModifiers();
    } finally {
      globals.game.settings.register = original;
    }
    expect(register).toHaveBeenCalledTimes(1);
    const [namespace, key, config] = register.mock.calls[0] as [string, string, Record<string, unknown>];
    expect([namespace, key]).toEqual(["ose", "situationalModifiers"]);
    expect(config.config).toBe(false);
    expect(config.type).toBeInstanceOf(foundry.data.fields.ArrayField);
    const element = (config.type as { element: { fields: Record<string, { options: { choices?: unknown } }> } })
      .element;
    expect(element).toBeInstanceOf(foundry.data.fields.SchemaField);
    expect(Object.keys(element.fields)).toEqual(["id", "label", "target", "value"]);
    const targetField = element.fields.target;
    expect(targetField?.options.choices).toEqual(TARGETS);
    expect(targetField?.options.choices).not.toContain("xp");
  });
});
