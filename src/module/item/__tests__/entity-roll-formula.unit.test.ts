/**
 * @file Unit checks for the unowned-spell guard in rollFormula.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

// The shared Foundry stub covers data models only; Item is needed to load the entity.
vi.stubGlobal("Item", class {});
const { default: OseItem } = await import("../entity");
const { default: OseDice } = await import("../../helpers-dice");

describe("OseItem.rollFormula", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("warns and aborts when an unowned spell uses @casterLevel", async () => {
    const warn = vi.fn();
    const format = vi.fn((key: string) => key);
    const rollSpy = vi.spyOn(OseDice, "Roll").mockResolvedValue(undefined as never);
    vi.stubGlobal("ui", { notifications: { warn } });
    vi.stubGlobal("game", { ...game, i18n: { ...game.i18n, format } });
    vi.stubGlobal(
      "Roll",
      class extends Roll {
        static validate = () => true;
      },
    );
    vi.stubGlobal("ChatMessage", { getSpeaker: () => ({}) });

    const item = {
      type: "spell",
      name: "Wandering Spell",
      actor: null,
      system: { roll: "(@casterLevel)d6 Creatures" },
      _source: {},
    };

    const result = await OseItem.prototype.rollFormula.call(item as never);

    expect(result).toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    expect(rollSpy).not.toHaveBeenCalled();
    expect(format).toHaveBeenCalledWith(
      "OSE.error.casterLevelNoActor",
      expect.objectContaining({ name: "Wandering Spell", formula: "(@casterLevel)d6 Creatures" }),
    );
  });
});
