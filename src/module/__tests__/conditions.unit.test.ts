import { describe, expect, it } from "vitest";
import {
  applyCondition,
  conditionEffects,
  parseCondition,
  parseConditions,
  planConditionApply,
  planConditionRemove,
  saveTarget,
} from "../conditions";

const valid = {
  id: "Burning",
  label: "Burning",
  icon: "icons/svg/fire.svg",
  timing: "start",
  formula: "1d6",
  save: "",
  saveOptions: {},
  changes: [{ key: "system.ac.mod", type: "add", value: -1 }],
};

const parseValid = () => {
  const condition = parseCondition(valid);
  if (!condition) throw new Error("valid condition failed to parse");
  return condition;
};

describe("parseCondition", () => {
  it("normalizes a valid definition", () => {
    expect(parseCondition(valid)).toEqual({
      ...valid,
      id: "burning",
      changes: [{ key: "system.ac.mod", type: "add", value: -1 }],
    });
  });

  it("rejects unusable ids and labels", () => {
    expect(parseCondition(null)).toBeNull();
    expect(parseCondition({ ...valid, id: "bad!", label: "Burning" })).toBeNull();
    expect(parseCondition({ ...valid, label: "" })).toBeNull();
  });

  it("rejects unknown effect paths and non-numeric changes", () => {
    expect(parseCondition({ ...valid, changes: [{ key: "system.anything", value: 1 }] })).toBeNull();
    expect(parseCondition({ ...valid, changes: [{ key: "system.ac.mod", value: "x" }] })).toBeNull();
  });

  it("drops invalid entries from a registry", () => {
    expect(
      parseConditions([valid, { id: "bad" }, { ...valid, id: "stunned", timing: "end" }]).map((c) => c.id),
    ).toEqual(["burning", "stunned"]);
  });

  it("keeps only boolean magic and poison save modifiers", () => {
    expect(
      parseCondition({
        ...valid,
        id: "poisoned",
        save: "death",
        saveOptions: { magic: true, poison: "yes", bonus: 2 },
      }),
    ).toMatchObject({
      save: "death",
      saveOptions: { magic: true },
    });
  });
});

describe("condition effects", () => {
  const actor = {
    effects: [
      { id: "e1", flags: { ose: { condition: "burning" } } },
      { id: "e2", flags: {} },
    ],
  };

  it("finds only the named condition effects", () => {
    expect(conditionEffects(actor, "burning")).toHaveLength(1);
  });

  it("does not duplicate an active condition", () => {
    const condition = parseValid();
    expect(planConditionApply(actor, condition)).toEqual({ create: [], deleteIds: [] });
    expect(planConditionRemove(actor, condition)).toEqual({ create: [], deleteIds: ["e1"] });
  });

  it("applies and removes through document helpers", async () => {
    const calls: string[] = [];
    const mutable: import("../conditions").ConditionActor = {
      effects: [],
      createEmbeddedDocuments: async (_type: string, data: unknown[]) => {
        calls.push(`create:${(data[0] as { flags: { ose: { condition: string } } }).flags.ose.condition}`);
      },
      deleteEmbeddedDocuments: async () => {
        calls.push("delete");
      },
    };
    const condition = parseValid();
    await applyCondition(mutable, condition, true);
    await applyCondition(mutable, condition, false);
    expect(calls).toEqual(["create:burning"]);
  });
});

describe("saveTarget", () => {
  it("reads a numeric save value", () => {
    expect(saveTarget({ system: { saves: { death: { value: 15 } } } }, "death")).toBe(15);
    expect(saveTarget({}, "death")).toBeNull();
  });
});
