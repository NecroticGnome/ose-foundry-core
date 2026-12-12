import { describe, expect, it, vi } from "vitest";
import { rollItem, updateItemQuantity, updateSpell } from "../inventory-actions";

vi.mock("../dialogs", () => ({ chooseItemType: vi.fn() }));

const mockItem = (type: string, actorType = "character") => ({
  type,
  actor: { type: actorType },
  system: { counter: { value: 3 } },
  update: vi.fn(),
  rollWeapon: vi.fn(),
  spendSpell: vi.fn(),
  rollFormula: vi.fn(),
});

describe("updateSpell", () => {
  it("maps the sheet field to the spell data", () => {
    const item = mockItem("spell");
    updateSpell(item, "cast", 2);
    updateSpell(item, "memorize", 4);
    updateSpell(item, "other", 9);
    expect(item.update.mock.calls).toEqual([[{ "system.cast": 2 }], [{ "system.memorized": 4 }]]);
  });
});

describe("updateItemQuantity", () => {
  it("updates only known quantity fields", () => {
    const item = mockItem("item");
    updateItemQuantity(item, "value", 2);
    updateItemQuantity(item, "max", 4);
    updateItemQuantity(item, "other", 9);
    expect(item.update.mock.calls).toEqual([[{ "system.quantity.value": 2 }], [{ "system.quantity.max": 4 }]]);
  });
});

describe("rollItem", () => {
  const options = { skipDialog: true };

  it.each([
    ["weapon", "rollWeapon"],
    ["spell", "spendSpell"],
    ["ability", "rollFormula"],
  ] as const)("rolls a %s with %s", async (type, method) => {
    const item = mockItem(type);
    await rollItem(item, options);
    expect(item[method]).toHaveBeenCalledWith(options);
    expect(item.update).not.toHaveBeenCalled();
  });

  it("uses up one of a monster's attacks", async () => {
    const item = mockItem("weapon", "monster");
    await rollItem(item, options);
    expect(item.update).toHaveBeenCalledWith({ "system.counter.value": 2 });
    expect(item.rollWeapon).toHaveBeenCalledWith(options);
  });
});
