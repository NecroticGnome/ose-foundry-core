import { describe, expect, it } from "vitest";
import { applyDeathsDoor, bleed, deathsDoor } from "../deaths-door";

describe("deathsDoor", () => {
  it("applies damage that leaves hp above 0 as usual", () => {
    expect(deathsDoor(10, 3, 10)).toEqual({ hp: 7 });
  });
  it("knocks out at 0 to -3hp", () => {
    expect(deathsDoor(5, 5, 10)).toEqual({ hp: 0, status: "unconscious" });
    expect(deathsDoor(5, 8, 10)).toEqual({ hp: -3, status: "unconscious" });
  });
  it("kills below -3hp, stopping at -10", () => {
    expect(deathsDoor(5, 9, 10)).toEqual({ hp: -4, status: "dead" });
    expect(deathsDoor(5, 50, 10)).toEqual({ hp: -10, status: "dead" });
    expect(deathsDoor(-5, 1, 10)).toEqual({ hp: -6, status: "dead" });
  });
  it("wakes with 1hp when healed at 0hp or below", () => {
    expect(deathsDoor(-5, -8, 10)).toEqual({ hp: 1, status: "awake" });
    expect(deathsDoor(0, -1, 10)).toEqual({ hp: 1, status: "awake" });
  });
  it("heals as usual above 0hp, up to max", () => {
    expect(deathsDoor(3, -20, 10)).toEqual({ hp: 10 });
  });
  it("changes nothing for 0 damage", () => {
    expect(deathsDoor(-5, 0, 10)).toEqual({ hp: -5 });
  });
});

describe("bleed", () => {
  it("loses 1hp, dying at -10", () => {
    expect(bleed(0)).toEqual({ hp: -1 });
    expect(bleed(-9)).toEqual({ hp: -10, status: "dead" });
  });
});

describe("applyDeathsDoor", () => {
  it("clears Dead when healed", async () => {
    const statuses = new Set(["dead", "unconscious"]);
    const actor = {
      update: async () => {},
      toggleStatusEffect: async (id: string, { active }: { active: boolean }) => {
        if (active) statuses.add(id);
        else statuses.delete(id);
      },
    } as unknown as Actor;
    await applyDeathsDoor(actor, deathsDoor(-10, -5, 10));
    expect([...statuses]).toEqual([]);
  });
});
