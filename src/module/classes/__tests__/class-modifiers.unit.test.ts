import { describe, expect, it } from "vitest";
import { classModifierChanges, readClassModifiers, setClassModifier } from "../class-modifiers";

describe("setClassModifier", () => {
  it("adds, replaces, and removes a key", () => {
    const rows = [{ key: "system.thac0.bba", value: 1 }];
    expect(setClassModifier(rows, "system.saves.death.value", 2)).toEqual([
      { key: "system.thac0.bba", value: 1 },
      { key: "system.saves.death.value", value: 2 },
    ]);
    expect(setClassModifier(rows, "system.thac0.bba", 3)).toEqual([{ key: "system.thac0.bba", value: 3 }]);
    expect(setClassModifier(rows, "system.thac0.bba", 0)).toEqual([]);
  });
});

describe("readClassModifiers", () => {
  it("reads v14 numeric changes and drops non-numeric values", () => {
    const effect = {
      system: {
        changes: [
          { key: "system.thac0.bba", type: "add", value: 2 },
          { key: "system.ac.mod", type: "add", value: "x" },
        ],
      },
    };
    expect(readClassModifiers(effect)).toEqual([{ key: "system.thac0.bba", value: 2 }]);
  });
});

describe("classModifierChanges", () => {
  it("writes additive changes", () => {
    expect(classModifierChanges([{ key: "system.ac.mod", value: -1 }])).toEqual([
      { key: "system.ac.mod", type: "add", value: -1 },
    ]);
  });
});
