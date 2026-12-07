import { afterEach, describe, expect, it, vi } from "vitest";
import type OseActor from "../../actor/entity";
import { actorsForLink, chanceLink, parseRollLinks, rollLink } from "../roll-links";

afterEach(() => vi.restoreAllMocks());

describe("parseRollLinks", () => {
  it("reads chance, save and ability links", () =>
    expect(parseRollLinks("[Hide](chance:2), [1-in-3](chance:1/3), [Save](save:death), [STR](ability:str)")).toEqual([
      { label: "Hide", kind: "chance", key: "2", die: 6 },
      { label: "1-in-3", kind: "chance", key: "1", die: 3 },
      { label: "Save", kind: "save", key: "death", die: 6 },
      { label: "STR", kind: "ability", key: "str", die: 6 },
    ]));
  it("ignores other links and unknown kinds", () =>
    expect(parseRollLinks("[a](https://x.y) [b](skill:listen) [c](chance:x)")).toEqual([]));
  it("ignores unknown saves and abilities", () =>
    expect(parseRollLinks("[a](save:fire) [b](ability:luck)")).toEqual([]));
  it("reads save aliases as their save", () =>
    expect(
      parseRollLinks(
        "[a](save:poison) [b](save:wands) [c](save:petrify) [d](save:petrification) [e](save:spells) [f](save:rods) [g](save:staves)",
      ).map((l) => l.key),
    ).toEqual(["death", "wand", "paralysis", "paralysis", "spell", "spell", "spell"]));
  it("keeps a valid chance:1/20 link", () =>
    expect(parseRollLinks("[Find secret doors](chance:1/20)")).toEqual([
      { label: "Find secret doors", kind: "chance", key: "1", die: 20 },
    ]));
  it("ignores chance links with a die below 2 or a target outside 1..die", () =>
    expect(parseRollLinks("[zero](chance:0) [die](chance:2/0) [one](chance:1/1) [high](chance:9/3)")).toEqual([]));
});

describe("chanceLink", () => {
  it("writes a d6 chance without the die", () => expect(chanceLink(2, 6)).toBe("[2-in-6](chance:2)"));
  it("writes other dice", () => expect(chanceLink(1, 3)).toBe("[1-in-3](chance:1/3)"));
  it("keeps a selected label, minus brackets", () =>
    expect(chanceLink(2, 6, "[Hear] noise")).toBe("[Hear noise](chance:2)"));
  it("takes its default label from the language key", () => {
    const format = vi.spyOn(game.i18n, "format").mockReturnValue("Localized label");
    expect(chanceLink(1, 20)).toBe("[Localized label](chance:1/20)");
    expect(format).toHaveBeenCalledWith("OSE.roll.chanceLabel", { target: "1", die: "20" });
  });
});

describe("rollLink", () => {
  it("uses the label", () => expect(rollLink("save", "death", "Save vs. Death")).toBe("[Save vs. Death](save:death)"));
});

describe("actorsForLink", () => {
  const character = { type: "character", name: "Hero" } as unknown as OseActor;
  const monster = { type: "monster", name: "Orc" } as unknown as OseActor;

  it("keeps every actor for save links", () =>
    expect(actorsForLink("save", [character, monster])).toEqual([character, monster]));
  it("keeps only characters for ability links", () =>
    expect(actorsForLink("ability", [monster, character])).toEqual([character]));
  it("keeps none when only unsupported actors are selected", () =>
    expect(actorsForLink("ability", [monster])).toEqual([]));
});
