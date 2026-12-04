import { describe, expect, it } from "vitest";
import { quickStartPregens } from "../index";

const actor = (type: string, cls: string, migrated = false) => ({
  type,
  _source: { system: { details: { class: cls } } },
  getFlag: () => migrated,
});
const pc = actor("character", "Thief");

describe("quickStartPregens", () => {
  it("takes the Quick-Start's unmigrated characters, created or updated", () => {
    const done = actor("character", "Cleric", true);
    const monster = actor("monster", "");
    const created = { Actor: [pc, monster, done] };
    const updated = { Actor: [actor("character", "Elf")] };
    expect(quickStartPregens({ pack: "ose.quickstart" }, created, updated)).toHaveLength(2);
  });
  it("ignores other adventures", () =>
    expect(quickStartPregens({ pack: "ose-advancedfantasytome.adventures" }, { Actor: [pc] }, {})).toEqual([]));
  it("copes with no actors", () => expect(quickStartPregens({ pack: "ose.quickstart" }, {}, {})).toEqual([]));
});
