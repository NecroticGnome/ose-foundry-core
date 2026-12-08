import { describe, expect, it } from "vitest";
import { abilityOwner, grantFor, groupedAbility, groupKey } from "../ability-groups";

const thief = { type: "class", key: "thief" };
const mu = { type: "class", key: "magic-user" };
const elf = { type: "race", key: "elf" };
const owners = [thief, mu, elf];
const ability = (extra = {}) => ({ requirements: "", ...extra });

describe("abilityOwner", () => {
  it("uses the granting class or race first", () => {
    expect(abilityOwner(ability({ grantedBy: mu, classKey: "thief", requirements: "thief" }), owners)).toBe(mu);
    expect(abilityOwner(ability({ grantedBy: elf }), owners)).toBe(elf);
  });

  it("keeps an ability set aside in the plain list", () => {
    expect(abilityOwner(ability({ grantedBy: { type: "none", key: "" }, requirements: "thief" }), owners)).toBeNull();
  });

  it("falls back to the class table link, then requirements", () => {
    expect(abilityOwner(ability({ classKey: "thief", requirements: "magic-user" }), owners)).toBe(thief);
    expect(abilityOwner(ability({ requirements: "Magic-User" }), owners)).toBe(mu);
    expect(abilityOwner(ability({ requirements: "Elf" }), owners)).toBe(elf);
  });

  it("prefers a class to a race in requirements", () => {
    expect(abilityOwner(ability({ requirements: "elf, thief" }), owners)).toBe(thief);
  });

  it("ignores a grant from a class the character no longer has", () => {
    expect(abilityOwner(ability({ grantedBy: { type: "class", key: "cleric" }, requirements: "thief" }), owners)).toBe(
      thief,
    );
  });

  it("prefers an explicit group override over the original grant", () => {
    expect(abilityOwner(ability({ grantedBy: mu, groupOverride: { type: "none", key: "" } }), owners)).toBeNull();
    expect(abilityOwner(ability({ grantedBy: mu, groupOverride: elf }), owners)).toBe(elf);
  });

  it("reads the override first but keeps the original grant for provenance", () => {
    const flags: Record<string, unknown> = { grantedBy: mu, groupOverride: elf };
    const item = {
      id: "a1",
      system: { requirements: "" },
      getFlag: (_scope: string, key: string) => flags[key],
    };

    expect(groupedAbility(item, "ose")).toEqual({
      grantedBy: mu,
      groupOverride: elf,
      classKey: undefined,
      requirements: "",
    });
  });

  it("leaves unmatched abilities in the plain list", () => {
    expect(abilityOwner(ability({ requirements: "dwarf" }), owners)).toBeNull();
    expect(abilityOwner(ability(), [])).toBeNull();
  });
});

describe("groupKey and grantFor", () => {
  it("round-trips a class, a race and the plain list", () => {
    expect(groupKey(mu)).toBe("class.magic-user");
    expect(grantFor("class.magic-user")).toEqual(mu);
    expect(grantFor(groupKey(elf))).toEqual(elf);
    expect(groupKey(null)).toBe("none");
    expect(grantFor("none")).toEqual({ type: "none", key: "" });
  });
});
