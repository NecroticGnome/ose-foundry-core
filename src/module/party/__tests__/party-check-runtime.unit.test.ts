import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rollPartyCheck } from "../party-check-runtime";

interface SentMessage {
  content: string;
  speaker?: { alias?: string };
  whisper?: string[];
}

const actor = (id: string, name: string, ownership: Record<string, number>, ability: Record<string, unknown>) => ({
  id,
  name,
  ownership,
  system: {},
  items: [{ name: "Hide in shadows", type: "ability", system: ability }],
});

describe("rollPartyCheck", () => {
  let sent: SentMessage[];
  let prompt: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    sent = [];
    prompt = vi.fn(async () => ({ label: "Hide", source: `ability:${encodeURIComponent("Hide in shadows")}` }));
    vi.stubGlobal("foundry", {
      utils: { escapeHTML: (value: string) => value },
      applications: { api: { DialogV2: { prompt } } },
    });
    vi.stubGlobal("ChatMessage", {
      getSpeaker: (speaker: { alias?: string }) => speaker,
      create: async (message: SentMessage) => {
        sent.push(message);
        return message;
      },
    });
    vi.stubGlobal("game", {
      i18n: {
        localize: (key: string) => key,
        format: (key: string, data: Record<string, unknown>) => `${key} ${Object.values(data).join(" ")}`,
      },
      users: [
        { id: "gm", isGM: true },
        { id: "p1", isGM: false },
        { id: "p2", isGM: false },
        { id: "stranger", isGM: false },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts one public card without outcomes and whispers each owner their own die and target", async () => {
    const hero = actor("a", "Hero", { p1: 3 }, { roll: "1d100", rollType: "below", effectiveTarget: 40 });
    const orc = actor("b", "Orc", { p2: 3 }, { roll: "1d6", rollType: "below", rollTarget: 3 });
    const unowned = actor("c", "Unowned", { default: 0 }, { roll: "1d20", rollType: "below", rollTarget: 9 });

    const result = await rollPartyCheck([hero, orc, unowned] as never);

    expect(prompt).toHaveBeenCalledOnce();
    expect(result?.rolls.map((roll) => [roll.actorId, roll.formula, roll.target])).toEqual([
      ["a", "1d100", 40],
      ["b", "1d6", 3],
      ["c", "1d20", 9],
    ]);
    expect(sent).toHaveLength(4);

    const [card, heroWhisper, orcWhisper, unownedWhisper] = sent;
    expect(card?.whisper).toBeUndefined();
    expect(card?.content).toContain("Hide");
    expect(card?.content).toContain("Hide in shadows");
    expect(card?.content).not.toContain("Hero");
    expect(card?.content).not.toContain("1d100");
    expect(card?.content).not.toContain("40");
    expect(card?.content).not.toContain("OSE.partyCheck.ScoreNote");

    expect(heroWhisper?.speaker?.alias).toBe("Hero");
    expect(heroWhisper?.whisper).toEqual(["gm", "p1"]);
    expect(heroWhisper?.content).toContain("1d100");
    expect(heroWhisper?.content).toContain("40");
    expect(heroWhisper?.content).not.toContain("1d6");

    expect(orcWhisper?.speaker?.alias).toBe("Orc");
    expect(orcWhisper?.whisper).toEqual(["gm", "p2"]);
    expect(orcWhisper?.content).toContain("1d6");
    expect(orcWhisper?.content).toContain("3");
    expect(orcWhisper?.content).not.toContain("1d100");

    expect(unownedWhisper?.speaker?.alias).toBe("Unowned");
    expect(unownedWhisper?.whisper).toEqual(["gm"]);
    expect(unownedWhisper?.content).toContain("1d20");
    expect(unownedWhisper?.content).toContain("9");
    expect(sent.every((message) => !message.whisper?.includes("stranger"))).toBe(true);
  });
});
