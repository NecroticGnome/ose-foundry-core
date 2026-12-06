import { afterEach, describe, expect, it, vi } from "vitest";
import type OseActor from "../../actor/entity";
import Dice from "../../helpers-dice";
import { actorsForLink, chanceLink, parseRollLinks, registerRollLinks, rollLink } from "../roll-links";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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
});

describe("chanceLink", () => {
  it("writes a d6 chance without the die", () => expect(chanceLink(2, 6)).toBe("[2-in-6](chance:2)"));
  it("writes other dice", () => expect(chanceLink(1, 3)).toBe("[1-in-3](chance:1/3)"));
  it("keeps a selected label, minus brackets", () =>
    expect(chanceLink(2, 6, "[Hear] noise")).toBe("[Hear noise](chance:2)"));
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
  it("keeps every actor for chance links", () =>
    expect(actorsForLink("chance", [character, monster])).toEqual([character, monster]));
});

/** Capture the enricher and click handler the module registers. */
const setupRollLinks = () => {
  const enrichers: { pattern: RegExp; enricher: (match: RegExpMatchArray) => HTMLElement }[] = [];
  let click: ((event: MouseEvent) => void) | undefined;
  vi.stubGlobal("document", {
    createElement: () => ({
      classList: { add: vi.fn() },
      dataset: {} as Record<string, string>,
      innerHTML: "",
      append: vi.fn(),
    }),
    addEventListener: (_type: string, handler: (event: MouseEvent) => void) => {
      click = handler;
    },
  });
  vi.stubGlobal("Hooks", { on: vi.fn() });
  vi.stubGlobal("CONFIG", { ...CONFIG, TextEditor: { enrichers } });
  registerRollLinks();
  const [entry] = enrichers;
  if (!entry) throw new Error("No roll-link enricher registered");
  return {
    enricher: (match: RegExpMatchArray) => entry.enricher(match),
    click: (event: MouseEvent) => click?.(event),
  };
};

const actor = (id: string, type = "character") =>
  ({ _id: id, type, name: id, rollSave: vi.fn(), rollCheck: vi.fn() }) as unknown as OseActor;

const chanceClick = () => ({
  target: {
    closest: () => ({ dataset: { kind: "chance", key: "1", die: "20" }, textContent: "Find secret doors" }),
  },
  preventDefault: vi.fn(),
});

describe("enriched roll links", () => {
  it("draws the parsed die for a chance:1/20 link", () => {
    const { enricher } = setupRollLinks();
    const element = enricher(["[Find secret doors](chance:1/20)", "Find secret doors", "chance:1/20"] as RegExpMatchArray);
    expect(element.innerHTML).toContain("fa-dice-d20");
    expect(element.dataset).toMatchObject({ kind: "chance", key: "1", die: "20" });
  });
});

describe("chance link clicks", () => {
  it("rolls for every selected actor and puts the actor in the roll data", () => {
    const hero = actor("hero");
    const orc = actor("orc", "monster");
    vi.stubGlobal("canvas", { tokens: { controlled: [{ actor: hero }, { actor: orc }] } });
    vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
    vi.stubGlobal("ChatMessage", { getSpeaker: vi.fn(() => ({ alias: "speaker" })) });
    const roll = vi.spyOn(Dice, "Roll").mockResolvedValue(undefined);
    const { click } = setupRollLinks();

    click(chanceClick() as unknown as MouseEvent);

    expect(roll).toHaveBeenCalledTimes(2);
    expect(
      roll.mock.calls.map(
        ([options]) => (options as { data: { actor: OseActor } }).data.actor,
      ),
    ).toEqual([hero, orc]);
    expect(roll.mock.calls[0]?.[0]).toMatchObject({
      parts: ["1d20"],
      data: { roll: { type: "below", target: 1 } },
    });
  });

  it("falls back to the user's character when no token is selected", () => {
    const character = actor("character");
    vi.stubGlobal("canvas", { tokens: { controlled: [] } });
    vi.stubGlobal("game", { ...game, user: { character } });
    vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
    vi.stubGlobal("ChatMessage", { getSpeaker: vi.fn(() => ({ alias: "speaker" })) });
    const roll = vi.spyOn(Dice, "Roll").mockResolvedValue(undefined);
    const { click } = setupRollLinks();

    click(chanceClick() as unknown as MouseEvent);

    expect(roll).toHaveBeenCalledTimes(1);
    expect((roll.mock.calls[0]?.[0] as { data: { actor: OseActor } }).data.actor).toBe(character);
  });

  it("warns instead of rolling a bare die when no actor is available", () => {
    const warn = vi.fn();
    vi.stubGlobal("canvas", { tokens: { controlled: [] } });
    vi.stubGlobal("game", { ...game, user: { character: undefined } });
    vi.stubGlobal("ui", { notifications: { warn } });
    vi.stubGlobal("ChatMessage", { getSpeaker: vi.fn(() => ({ alias: "speaker" })) });
    const roll = vi.spyOn(Dice, "Roll").mockResolvedValue(undefined);
    const { click } = setupRollLinks();

    click(chanceClick() as unknown as MouseEvent);

    expect(warn).toHaveBeenCalledWith("OSE.error.noTokenControlled", { localize: true });
    expect(roll).not.toHaveBeenCalled();
  });
});
