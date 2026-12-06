import { describe, expect, it, vi } from "vitest";

// The character sheet reads Foundry application classes at import time, which
// the shared data-model stub does not provide. Supply just that surface.
const mixin = (Base: new (...args: never[]) => object) => class extends Base {};
Object.assign((globalThis as { foundry: Record<string, unknown> }).foundry, {
  applications: {
    api: {
      HandlebarsApplicationMixin: mixin,
      ApplicationV2: class {},
    },
    sheets: {
      ActorSheetV2: class {},
    },
    ux: {
      TextEditor: { implementation: class {} },
      DragDrop: class {},
    },
  },
});

const { default: OseActorSheetCharacter } = await import("../character-sheet");

describe("character sheet ability-score roll", () => {
  it("passes the triggering event to rollLoyalty as its options", () => {
    const rollLoyalty = vi.fn();
    const rollCheck = vi.fn();
    const event = { type: "click" };
    const target = { closest: () => ({ dataset: { stat: "lr" } }) };

    (OseActorSheetCharacter._onRollAbilityScore as (this: unknown, ...args: unknown[]) => unknown).call(
      { actor: { rollLoyalty, rollCheck } },
      event,
      target,
    );

    expect(rollLoyalty).toHaveBeenCalledWith({ event });
    expect(rollCheck).not.toHaveBeenCalled();
  });
});
