import { describe, expect, it } from "vitest";
import type { ClassLevelRow } from "../progression";
import {
  buildSpellPools,
  casterLevelOf,
  classSpellLevels,
  monsterCasterLevel,
  type PoolClass,
  type PoolSpell,
  spellLevels,
} from "../spells";

const row = (spellSlots: Record<string, number>): ClassLevelRow => ({
  xp: 0,
  hd: "1d4",
  hdcon: true,
  thac0: 19,
  bba: 0,
  saves: { death: 13, wand: 14, paralysis: 13, breath: 16, spell: 15 },
  spellSlots,
});
const cls = (id: string, name: string, key: string, levels: ClassLevelRow[], level = 1, spellList = ""): PoolClass => ({
  id,
  name,
  key,
  spellList,
  level,
  levels,
});
const spell = (id: string, lvl: number, list: string, over: Partial<PoolSpell> = {}): PoolSpell => ({
  id,
  lvl,
  class: list,
  castAs: "",
  cast: 0,
  ...over,
});

const cleric = cls("c", "Cleric", "cleric", [row({}), row({ 1: 1 })], 2);
const mage = cls("m", "Magic-User", "magic-user", [row({ 1: 1 }), row({ 1: 2 })], 2);
const fighter = cls("f", "Fighter", "fighter", [row({}), row({})], 2);

describe("buildSpellPools", () => {
  it("gives each casting class its own slots", () => {
    const { pools } = buildSpellPools([cleric, mage, fighter], []);
    expect(pools.map((p) => [p.key, p.slots])).toEqual([
      ["cleric", { 1: { max: 1, used: 0 } }],
      ["magic-user", { 1: { max: 2, used: 0 } }],
    ]);
  });

  it("counts a caster with no slots yet", () => {
    const { pools } = buildSpellPools([cls("c", "Cleric", "cleric", [row({}), row({ 1: 1 })], 1)], []);
    expect(pools.map((p) => p.key)).toEqual(["cleric"]);
  });

  it("places spells by their list", () => {
    const { assignment } = buildSpellPools([cleric, mage], [spell("s1", 1, "Cleric"), spell("s2", 1, "magic user")]);
    expect(assignment).toEqual({ s1: "cleric", s2: "magic-user" });
  });

  it("uses a class's spell list setting", () => {
    const elf = cls("e", "Elf", "elf", [row({ 1: 1 })], 1, "Magic-User");
    expect(buildSpellPools([cleric, elf], [spell("s", 1, "Magic-User")]).assignment).toEqual({ s: "elf" });
  });

  it("puts everything in the only pool", () => {
    expect(buildSpellPools([mage], [spell("s", 1, "Druid")]).assignment).toEqual({ s: "magic-user" });
  });

  it("leaves unmatched spells unallocated with several pools", () => {
    const result = buildSpellPools([cleric, mage], [spell("s", 1, "Druid")]);
    expect(result.assignment).toEqual({ s: null });
    expect(result.other).toEqual(["s"]);
  });

  it("honours an explicit allocation over the list", () => {
    const result = buildSpellPools([cleric, mage], [spell("s", 1, "Cleric", { castAs: "magic-user" })]);
    expect(result.assignment).toEqual({ s: "magic-user" });
  });

  it("keeps spells deliberately set aside out of every pool", () => {
    expect(buildSpellPools([mage], [spell("s", 1, "Magic-User", { castAs: "none" })]).assignment).toEqual({ s: null });
  });

  it("falls back to the list when the allocated class is gone", () => {
    expect(buildSpellPools([cleric, mage], [spell("s", 1, "Cleric", { castAs: "druid" })]).assignment).toEqual({
      s: "cleric",
    });
  });

  it("reports a spell whose Cast As class is not on the character", () => {
    const result = buildSpellPools([cleric, mage], [spell("s", 1, "Cleric", { castAs: "druid" })]);
    expect(result.fallbacks).toEqual([{ id: "s", pool: "Cleric" }]);
  });

  it("reports a spell that only fits the single pool", () => {
    expect(buildSpellPools([mage], [spell("s", 1, "Druid")]).fallbacks).toEqual([{ id: "s", pool: "Magic-User" }]);
  });

  it("does not report spells placed by their own list or an explicit choice", () => {
    const result = buildSpellPools(
      [cleric, mage],
      [
        spell("a", 1, "Cleric"),
        spell("b", 1, "Magic-User", { castAs: "cleric" }),
        spell("c", 1, "Cleric", { castAs: "none" }),
      ],
    );
    expect(result.fallbacks).toEqual([]);
  });

  it("counts cast spells against their own pool", () => {
    const { pools } = buildSpellPools(
      [cleric, mage],
      [spell("a", 1, "Cleric", { cast: 1 }), spell("b", 1, "Magic-User", { cast: 2 })],
    );
    expect(pools.map((p) => p.slots[1]?.used)).toEqual([1, 2]);
  });

  it("gives same-list classes separate pools, filling the first", () => {
    const paladin = cls("p", "Paladin", "paladin", [row({ 1: 1 })], 1, "Cleric");
    const result = buildSpellPools([cleric, paladin], [spell("s", 1, "Cleric")]);
    expect(result.pools.map((p) => p.key)).toEqual(["cleric", "paladin"]);
    expect(result.assignment).toEqual({ s: "cleric" });
  });

  it("adds effect slots to the first pool with slots at that level", () => {
    const { pools } = buildSpellPools([cleric, mage], [], { 1: 1 });
    expect(pools.map((p) => p.slots[1]?.max)).toEqual([2, 2]);
  });

  it("adds effect slots at a level no pool has to the first pool", () => {
    const { pools } = buildSpellPools([cleric, mage], [], { 9: 1 });
    expect(pools.map((p) => p.slots[9]?.max)).toEqual([1, undefined]);
  });

  it("removes slots for a negative effect, down to 0", () => {
    const { pools } = buildSpellPools([mage], [], { 1: -5 });
    expect(pools[0]?.slots[1]?.max).toBe(0);
  });

  it("leaves spells alone when no class has a spell table", () => {
    const witch = cls("w", "Witch", "witch", []);
    const result = buildSpellPools([witch, fighter], [spell("s", 1, "Witch")]);
    expect(result.pools).toEqual([]);
    expect(result.other).toEqual([]);
  });
});

describe("casterLevelOf", () => {
  const fighter6 = cls("f", "Fighter", "fighter", [row({}), row({})], 6);
  const mage5 = cls("m", "Magic-User", "magic-user", [row({ 1: 1 }), row({ 1: 2 })], 5);
  const level = (classes: PoolClass[], s: PoolSpell, fallback = 6) => {
    const { pools, assignment } = buildSpellPools(classes, [s]);
    return casterLevelOf(classes, pools, assignment, s.id, fallback);
  };
  it("uses the level of the class the spell is cast as", () => {
    expect(level([fighter6, mage5], spell("fb", 3, "Magic-User"))).toBe(5);
  });
  it("uses the chosen pool over the spell list", () => {
    const cleric3 = cls("c", "Cleric", "cleric", [row({ 1: 1 }), row({ 1: 1 }), row({ 1: 2 })], 3);
    expect(level([cleric3, mage5], spell("x", 1, "Magic-User", { castAs: "cleric" }))).toBe(3);
  });
  it("prefers the highest caster level when no pool is assigned", () => {
    const cleric3 = cls("c", "Cleric", "cleric", [row({ 1: 1 }), row({ 1: 1 }), row({ 1: 2 })], 3);
    expect(level([cleric3, fighter6, mage5], spell("x", 1, "Druid", { castAs: "none" }), 6)).toBe(5);
  });
  it("falls back when no class has a spell pool or there are no classes", () => {
    expect(level([fighter6], spell("x", 1, "Druid", { castAs: "none" }), 6)).toBe(6);
    expect(level([], spell("x", 1, "Magic-User"), 4)).toBe(4);
  });
});

describe("monsterCasterLevel", () => {
  it("uses the set caster level, else the HD count", () => {
    expect(monsterCasterLevel(18, "11**")).toBe(18);
    expect(monsterCasterLevel(null, "11**")).toBe(11);
    expect(monsterCasterLevel("", "3+1*")).toBe(3);
    expect(monsterCasterLevel(undefined, "")).toBe(0);
  });
});

describe("spellLevels", () => {
  it("lists levels 1 to the given maximum", () => {
    expect(spellLevels(9)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  });
  it("defaults to 6 for a missing or invalid maximum", () => {
    for (const v of [undefined, 0, -2, "x"]) expect(spellLevels(v)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });
  it("rounds a fractional maximum down", () => {
    expect(spellLevels(7.8)).toHaveLength(7);
  });
});

describe("classSpellLevels", () => {
  it("uses the class's maximum spell level", () => {
    expect(classSpellLevels({ maxSpellLevel: 9, levels: [] })).toHaveLength(9);
    expect(classSpellLevels({ maxSpellLevel: 3, levels: [] })).toHaveLength(3);
  });
  it("still includes higher levels the class has slots for", () => {
    expect(classSpellLevels({ maxSpellLevel: 6, levels: [row({ 1: 1 }), row({ 8: 1, 9: 0 })] })).toHaveLength(8);
  });
});
