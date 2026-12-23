import { describe, expect, it } from "vitest";
import {
  abilityChoices,
  checkForActor,
  type PartyCheckActor,
  parsePartyCheck,
  partyCheckCard,
  partyCheckInstruction,
  targetFor,
} from "../party-check";

const [hero, orc, noData] = [
  {
    id: "a",
    name: "Hero",
    system: { exploration: { ld: 2 }, scores: { str: { value: 15 } }, saves: { death: { value: 15 } } },
    items: [
      {
        name: "Hide in shadows",
        type: "ability",
        system: { roll: "1d100", rollType: "below", rollTarget: 25, effectiveTarget: 40 },
      },
    ],
  },
  {
    id: "b",
    name: "Orc",
    system: { exploration: { ld: 5 }, scores: { str: { value: 9 } }, saves: { death: { value: 11 } } },
    items: [
      {
        name: "Hide in shadows",
        type: "ability",
        system: { roll: "1d6", rollType: "below", rollTarget: 3 },
      },
    ],
  },
  { id: "c", name: "No data", system: {} },
] as [PartyCheckActor, PartyCheckActor, PartyCheckActor];

describe("parsePartyCheck", () => {
  it("reads the chosen source and ignores any hand-picked formula", () => {
    expect(parsePartyCheck({ label: "Listen", formula: "2d6", source: "exploration:ld" })).toEqual({
      label: "Listen",
      source: { type: "exploration", key: "ld" },
    });
  });

  it("keeps encoded ability names with spaces", () => {
    expect(parsePartyCheck({ label: "Sneak", source: `ability:${encodeURIComponent("Hide in shadows")}` })).toEqual({
      label: "Sneak",
      source: { type: "ability", key: "Hide in shadows" },
    });
  });

  it("rejects empty labels, unknown sources, and broken encoding", () => {
    expect(parsePartyCheck({ label: "", source: "exploration:ld" })).toBeNull();
    expect(parsePartyCheck({ label: "x", source: "formula:1d6" })).toBeNull();
    expect(parsePartyCheck({ label: "x", source: "ability:%E0%A4%A" })).toBeNull();
    expect(parsePartyCheck(null)).toBeNull();
  });
});

describe("abilityChoices", () => {
  it("lists each rollable ability once, keeping the first spelling found", () => {
    const variant: PartyCheckActor = {
      id: "d",
      name: "Variant",
      items: [
        { name: "HIDE IN SHADOWS", type: "ability", system: { roll: "1d6" } },
        { name: "  hide in shadows  ", type: "ability", system: { roll: "1d6" } },
        { name: "Open doors", type: "ability", system: { roll: "1d6" } },
      ],
    };
    const second: PartyCheckActor = {
      id: "e",
      name: "Second",
      items: [{ name: "open doors", type: "ability", system: { roll: "1d6" } }],
    };
    expect(abilityChoices([hero, variant, second, orc, noData])).toEqual(["Hide in shadows", "Open doors"]);
  });
});

describe("targetFor", () => {
  it("reads stored targets and the ability's derived target", () => {
    expect(targetFor(hero, { type: "exploration", key: "ld" })).toBe(2);
    expect(targetFor(hero, { type: "score", key: "str" })).toBe(15);
    expect(targetFor(hero, { type: "save", key: "death" })).toBe(15);
    expect(targetFor(hero, { type: "ability", key: "Hide in shadows" })).toBe(40);
    expect(targetFor(orc, { type: "ability", key: "Hide in shadows" })).toBe(3);
    expect(targetFor(noData, { type: "exploration", key: "ld" })).toBeNull();
  });
});

describe("checkForActor", () => {
  it("takes the exploration, score, and save dice from the system's own rules", () => {
    expect(checkForActor(hero, { type: "exploration", key: "ld" })).toEqual({
      actorId: "a",
      name: "Hero",
      formula: "1d6",
      direction: "below",
      target: 2,
    });
    expect(checkForActor(hero, { type: "score", key: "str" })).toMatchObject({
      formula: "1d20",
      direction: "check",
      target: 15,
    });
    expect(checkForActor(hero, { type: "save", key: "death" })).toMatchObject({
      formula: "1d20",
      direction: "above",
      target: 15,
    });
    expect(checkForActor(noData, { type: "exploration", key: "ld" })).toBeNull();
  });

  it("keeps each actor's thief skill die and derived target", () => {
    const source = { type: "ability", key: "Hide in shadows" } as const;
    expect(checkForActor(hero, source)).toMatchObject({ formula: "1d100", direction: "below", target: 40 });
    expect(checkForActor(orc, source)).toMatchObject({ formula: "1d6", direction: "below", target: 3 });
    expect(checkForActor(noData, source)).toBeNull();
  });

  it("matches a chosen ability name regardless of capitalisation", () => {
    expect(targetFor(hero, { type: "ability", key: "HIDE IN SHADOWS" })).toBe(40);
    expect(checkForActor(orc, { type: "ability", key: "hide in shadows" })).toMatchObject({
      formula: "1d6",
      target: 3,
    });
  });
});

describe("chat cards", () => {
  const check = parsePartyCheck({ label: "Hide", source: "ability:Hide%20in%20shadows" });

  it("names only the check in public and gives each player their own roll", () => {
    if (!check) throw new Error("expected a valid check");
    const own = checkForActor(orc, check.source);
    if (!own) throw new Error("expected an actor check");
    expect(partyCheckCard(check)).toContain("Hide");
    expect(partyCheckCard(check)).not.toContain("Hero");
    expect(partyCheckCard(check)).not.toContain("40");
    expect(partyCheckInstruction(check, own)).toContain("1d6");
    expect(partyCheckInstruction(check, own)).toContain("3");
    expect(partyCheckInstruction(check, own)).not.toContain("Hero");
  });

  it("names the ability being rolled on the public card and in the player instruction", () => {
    if (!check) throw new Error("expected a valid check");
    const own = checkForActor(orc, check.source);
    if (!own) throw new Error("expected an actor check");
    expect(partyCheckCard(check)).toContain("Hide in shadows");
    expect(partyCheckInstruction(check, own)).toContain("Hide in shadows");
    const listen = parsePartyCheck({ label: "Listen", source: "exploration:ld" });
    if (!listen) throw new Error("expected an exploration check");
    expect(partyCheckCard(listen)).toContain("OSE.exploration.ld.long");
  });

  it("adds the score check rule to the player's instruction", () => {
    if (!check) throw new Error("expected a valid check");
    const score = parsePartyCheck({ label: check.label, source: "score:str" });
    if (!score) throw new Error("expected a score check");
    const own = checkForActor(hero, score.source);
    if (!own) throw new Error("expected an actor check");
    expect(partyCheckInstruction(score, own)).toContain("OSE.partyCheck.ScoreNote");
  });
});
