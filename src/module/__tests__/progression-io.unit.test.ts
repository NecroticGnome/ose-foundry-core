import { describe, expect, it } from "vitest";
import { exportProgression, importProgression } from "../classes/progression-io";

const row = (xp: number, thac0 = 19) => ({
  xp,
  hd: "1d8",
  hdcon: true,
  thac0,
  bba: 20 - thac0,
  saves: { death: 15, wand: 15, paralysis: 15, breath: 15, spell: 15 },
  spellSlots: { 1: 1 },
});

describe("exportProgression", () => {
  it("round-trips complete rows", () => {
    const rows = [row(0), row(2000, 18)];
    expect(importProgression(exportProgression(rows as never))).toEqual(rows);
  });
});

describe("importProgression", () => {
  it("rejects malformed JSON and empty lists", () => {
    expect(() => importProgression("{")).toThrow("not valid JSON");
    expect(() => importProgression("[]")).toThrow("non-empty array");
  });

  it("rejects missing numeric fields", () => {
    expect(() => importProgression(JSON.stringify([{ xp: "x", thac0: 19, bba: 0, saves: {} }]))).toThrow("numeric");
  });

  it("fills missing saves and spell slots with zero", () => {
    const rows = importProgression(JSON.stringify([{ xp: 0, hd: "1d6", thac0: 19, bba: 0 }]));
    expect(rows[0]?.saves).toEqual({ death: 0, wand: 0, paralysis: 0, breath: 0, spell: 0 });
    expect(rows[0]?.spellSlots).toEqual({});
  });
});
