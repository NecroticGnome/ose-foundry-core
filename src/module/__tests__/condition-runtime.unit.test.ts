import { afterEach, describe, expect, it, vi } from "vitest";
import { processConditionTurn } from "../condition-runtime";
import type { ConditionDefinition } from "../conditions";

const burning: ConditionDefinition = {
  id: "burning",
  label: "OSE.conditions.Burning",
  icon: "icons/svg/fire.svg",
  timing: "end",
  formula: "1d6",
  save: "",
  saveOptions: {},
  changes: [],
};

const poisoned: ConditionDefinition = {
  ...burning,
  id: "poisoned",
  formula: "",
  save: "death",
  saveOptions: { magic: true, poison: true },
};

const hasted: ConditionDefinition = { ...burning, id: "hasted", timing: "start" };

const stubEnvironment = ({
  conditionTurns = true,
  isActiveGM = true,
  conditions = [burning, hasted] as ConditionDefinition[],
} = {}) => {
  const create = vi.fn();
  vi.stubGlobal("game", {
    ...game,
    user: { isActiveGM },
    settings: {
      get: (_namespace: string, key: string) => {
        if (key === "conditions") return conditions;
        if (key === "conditionTurns") return conditionTurns;
        return undefined;
      },
    },
  });
  vi.stubGlobal(
    "Roll",
    class {
      async evaluate() {
        return { total: 3 };
      }
    },
  );
  vi.stubGlobal("ChatMessage", { create });
  return create;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("processConditionTurn", () => {
  it("resolves end conditions on the combatant whose turn ended", async () => {
    const create = stubEnvironment();
    const applyDamage = vi.fn(async () => {});
    const actor = { effects: [{ id: "e1", flags: { ose: { condition: "burning" } } }], applyDamage };

    const processed = await processConditionTurn({ actor }, "end");

    expect(processed).toEqual(["end:burning"]);
    expect(applyDamage).toHaveBeenCalledWith(3);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("resolves start conditions on the incoming combatant", async () => {
    stubEnvironment();
    const applyDamage = vi.fn(async () => {});
    const actor = { effects: [{ id: "e2", flags: { ose: { condition: "hasted" } } }], applyDamage };

    expect(await processConditionTurn({ actor }, "start")).toEqual(["start:hasted"]);
    expect(applyDamage).toHaveBeenCalledWith(3);
  });

  it("does nothing without a combatant actor", async () => {
    stubEnvironment();
    expect(await processConditionTurn(undefined, "end")).toEqual([]);
    expect(await processConditionTurn({ actor: null }, "end")).toEqual([]);
  });

  it("respects the opt-in setting and the active GM gate", async () => {
    const disabled = stubEnvironment({ conditionTurns: false });
    const actor = { effects: [{ id: "e1", flags: { ose: { condition: "burning" } } }], applyDamage: vi.fn() };
    expect(await processConditionTurn({ actor }, "end")).toEqual([]);
    expect(disabled).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
    stubEnvironment({ isActiveGM: false });
    expect(await processConditionTurn({ actor }, "end")).toEqual([]);
  });

  it("rolls throwing saves through actor.rollSave with the condition modifiers", async () => {
    const create = stubEnvironment({ conditions: [poisoned] });
    const rollSave = vi.fn(async () => ({ total: 12 }));
    const deleteEmbeddedDocuments = vi.fn(async () => {});
    const actor = {
      effects: [{ id: "e1", flags: { ose: { condition: "poisoned" } } }],
      system: { saves: { death: { value: 12 } } },
      rollSave,
      deleteEmbeddedDocuments,
    };

    expect(await processConditionTurn({ actor }, "end")).toEqual(["end:poisoned"]);
    expect(rollSave).toHaveBeenCalledWith("death", {
      fastForward: true,
      chatMessage: false,
      magic: true,
      poison: true,
    });
    expect(deleteEmbeddedDocuments).toHaveBeenCalledWith("ActiveEffect", ["e1"]);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("keeps the condition when the actor save fails", async () => {
    const create = stubEnvironment({ conditions: [poisoned] });
    const rollSave = vi.fn(async () => ({ total: 11 }));
    const deleteEmbeddedDocuments = vi.fn(async () => {});
    const actor = {
      effects: [{ id: "e1", flags: { ose: { condition: "poisoned" } } }],
      system: { saves: { death: { value: 12 } } },
      rollSave,
      deleteEmbeddedDocuments,
    };

    expect(await processConditionTurn({ actor }, "end")).toEqual(["end:poisoned"]);
    expect(deleteEmbeddedDocuments).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });
});
