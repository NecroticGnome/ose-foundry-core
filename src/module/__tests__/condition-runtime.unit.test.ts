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
  changes: [],
};

const hasted: ConditionDefinition = { ...burning, id: "hasted", timing: "start" };

const stubEnvironment = ({ conditionTurns = true, isActiveGM = true } = {}) => {
  const create = vi.fn();
  vi.stubGlobal("game", {
    ...game,
    user: { isActiveGM },
    settings: {
      get: (_namespace: string, key: string) => {
        if (key === "conditions") return [burning, hasted];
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
});
