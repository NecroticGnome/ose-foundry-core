import { afterEach, describe, expect, it, vi } from "vitest";
import type OseActor from "../../actor/entity";
import { actorsForLink, chanceLink, parseRollLinks, registerRollLinks, rollLink } from "../roll-links";

afterEach(() => vi.restoreAllMocks());

describe("parseRollLinks", () => {
  it("reads chance, save and ability links", () =>
    expect(parseRollLinks("[Hide](chance:2), [1-in-3](chance:1/3), [Save](save:death), [STR](ability:str)")).toEqual([
      { label: "Hide", kind: "chance", key: "2", die: 6 },
      { label: "1-in-3", kind: "chance", key: "1", die: 3 },
      { label: "Save", kind: "save", key: "death", die: 6 },
      { label: "STR", kind: "ability", key: "str", die: 6 },
    ]));
  it("reads exploration skill links", () =>
    expect(parseRollLinks("[LD](skill:ld), [FT](skill:ft)")).toEqual([
      { label: "LD", kind: "skill", key: "ld", die: 6 },
      { label: "FT", kind: "skill", key: "ft", die: 6 },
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

type Handler = (event: unknown) => void;
type MenuEntry = { action: string; title?: string; children?: { action: string }[] };
type MenuConfig = { ose?: { entries: MenuEntry[] }; format?: { entries: unknown[] } };
type MenuBuilder = (menu: unknown, config: MenuConfig) => void;

const register = () => {
  const listeners: Record<string, Handler> = {};
  const enrichers: { pattern: RegExp; enricher: (match: RegExpMatchArray) => HTMLElement }[] = [];
  let buildMenu: MenuBuilder | undefined;
  vi.stubGlobal("document", {
    addEventListener: (type: string, fn: Handler) => {
      listeners[type] = fn;
    },
    createElement: () => ({
      classList: { add: vi.fn() },
      dataset: {} as Record<string, string>,
      innerHTML: "",
      append: vi.fn(),
    }),
  });
  vi.stubGlobal("Hooks", {
    on: (_name: string, fn: MenuBuilder) => {
      buildMenu = fn;
    },
  });
  const ose = (globalThis as unknown as { CONFIG: { OSE: unknown } }).CONFIG.OSE;
  vi.stubGlobal("CONFIG", { OSE: ose, TextEditor: { enrichers } });
  registerRollLinks();
  return {
    click: (event: unknown) => listeners.click?.(event),
    buildMenu: (config: MenuConfig) => buildMenu?.({ schema: { nodes: {} } }, config),
    enrich: (match: RegExpMatchArray) => enrichers[0]?.enricher(match),
  };
};

afterEach(() => vi.unstubAllGlobals());

describe("roll link enrichment", () => {
  it("draws the die named by a chance link", () => {
    const { enrich } = register();
    const element = enrich([
      "[Find secret doors](chance:1/20)",
      "Find secret doors",
      "chance:1/20",
    ] as RegExpMatchArray);
    expect(element?.innerHTML).toContain("fa-dice-d20");
    expect(element?.dataset).toMatchObject({ kind: "chance", key: "1", die: "20" });
  });
});

describe("editor menu", () => {
  it("offers one exploration-skill entry per configured skill", () => {
    const { buildMenu } = register();
    const config: MenuConfig = { format: { entries: [] } };
    buildMenu(config);
    const skills = config.ose?.entries.find((e) => e.action === "ose-skills");
    expect(skills?.title).toBe("OSE.editor.Skills");
    expect(skills?.children?.map((c) => c.action)).toEqual(
      Object.keys(
        (globalThis as unknown as { CONFIG: { OSE: { exploration_skills: object } } }).CONFIG.OSE.exploration_skills,
      ).map((key) => `ose-skill-${key}`),
    );
  });
});

describe("module load", () => {
  it("loads before the init hook creates CONFIG.OSE", async () => {
    vi.resetModules();
    // src/ose.js assigns CONFIG.OSE inside its init hook, after this module has been evaluated.
    vi.stubGlobal("CONFIG", { TextEditor: { enrichers: [] } });
    const { parseRollLinks: parse } = await import("../roll-links");
    expect(parse("[LD](skill:ld)")).toEqual([{ label: "LD", kind: "skill", key: "ld", die: 6 }]);
  });
});

describe("roll link click", () => {
  it("rolls the exploration skill on each selected actor", () => {
    const { click } = register();
    const actor = { type: "character", rollExploration: vi.fn(), rollSave: vi.fn(), rollCheck: vi.fn() };
    vi.stubGlobal("canvas", { tokens: { controlled: [{ actor }] } });
    const link = { dataset: { kind: "skill", key: "ld", die: "6" }, textContent: "LD" };
    const event = { target: { closest: () => link }, preventDefault: vi.fn() };
    click(event);
    expect(actor.rollExploration).toHaveBeenCalledWith("ld", { event });
    expect(actor.rollCheck).not.toHaveBeenCalled();
  });

  it("warns instead of rolling a skill when only a monster is selected", () => {
    const { click } = register();
    const monster = { type: "monster", rollExploration: vi.fn(), rollSave: vi.fn(), rollCheck: vi.fn() };
    const warn = vi.fn();
    vi.stubGlobal("ui", { notifications: { warn } });
    vi.stubGlobal("canvas", { tokens: { controlled: [{ actor: monster }] } });
    const link = { dataset: { kind: "skill", key: "ld", die: "6" }, textContent: "LD" };
    const event = { target: { closest: () => link }, preventDefault: vi.fn() };
    click(event);
    expect(monster.rollExploration).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("OSE.error.noActorForRoll", { localize: true });
  });
});

describe("actorsForLink", () => {
  const character = { type: "character", name: "Hero" } as unknown as OseActor;
  const monster = { type: "monster", name: "Orc" } as unknown as OseActor;

  it("keeps every actor for save links", () =>
    expect(actorsForLink("save", [character, monster])).toEqual([character, monster]));
  it("keeps only characters for ability links", () =>
    expect(actorsForLink("ability", [monster, character])).toEqual([character]));
  it("keeps only characters for skill links", () =>
    expect(actorsForLink("skill", [monster, character])).toEqual([character]));
  it("keeps none when only unsupported actors are selected", () =>
    expect(actorsForLink("ability", [monster])).toEqual([]));
});
