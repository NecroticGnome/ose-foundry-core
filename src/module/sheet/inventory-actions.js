/**
 * @file Action handlers for inventory operations (equip, stow, add, remove,
 *       quantity, container moves, rolls).
 */
import { chooseItemType } from "./dialogs";

const getItemFromElement = (sheet, element) => sheet.actor.items.get(element.closest(".item-entry")?.dataset.itemId);

export const useConsumable = (sheet, target, decrement) => {
  const item = getItemFromElement(sheet, target);
  if (!item) return null;
  let {
    quantity: { value: quantity },
  } = item.system;
  return item.update({
    "system.quantity.value": decrement ? --quantity : ++quantity,
  });
};

export const updateSpell = async (item, field, value) => {
  if (field === "cast") return item.update({ "system.cast": value });
  if (field === "memorize") return item.update({ "system.memorized": value });
};

export const resetSpells = async (sheet, target) => {
  const spellsContainer = target.closest(".inventory.spells");
  const spellElements = spellsContainer.querySelectorAll(".item-entry");

  const updates = [];
  for (const el of spellElements) {
    const { itemId } = el.dataset;
    const item = sheet.actor.items.get(itemId);
    if (item?.system) {
      updates.push({ _id: item.id, "system.cast": item.system.memorized });
    }
  }
  if (updates.length > 0) {
    await sheet.actor.updateEmbeddedDocuments("Item", updates);
  }
};

export const rollItem = async (item, { skipDialog } = {}) => {
  if (item.type === "weapon") {
    if (item.actor.type === "monster") {
      await item.update({ "system.counter.value": item.system.counter.value - 1 });
    }
    item.rollWeapon({ skipDialog });
  } else if (item.type === "spell") {
    await item.spendSpell({ skipDialog });
  } else {
    await item.rollFormula({ skipDialog });
  }
};

export const updateItemQuantity = async (item, field, value) => {
  if (field === "value") return item.update({ "system.quantity.value": value });
  if (field === "max") return item.update({ "system.quantity.max": value });
};

export const toggleItemEquipped = (item) => item.update({ system: { equipped: !item.system.equipped } });

export const removeItemFromActor = async (actor, item) => {
  if (item.type === "ability" || item.type === "spell") {
    return actor.deleteEmbeddedDocuments("Item", [item._id]);
  }
  if (item.type !== "container" && item.system.containerId !== "") {
    const { containerId } = item.system;
    const newItemIds = actor.items.get(containerId).system.itemIds.filter((o) => o !== item.id);
    await actor.updateEmbeddedDocuments("Item", [{ _id: containerId, system: { itemIds: newItemIds } }]);
  }
  if (item.type === "container" && item.system.itemIds) {
    const updateData = item.system.itemIds.reduce((acc, val) => {
      if (actor.items.get(val)) acc.push({ _id: val, "system.containerId": "" });
      return acc;
    }, []);
    await actor.updateEmbeddedDocuments("Item", updateData);
  }
  return actor.deleteEmbeddedDocuments("Item", [item._id]);
};

export const promptRemoveItemFromActor = (sheet, item) =>
  foundry.applications.api.DialogV2.confirm({
    window: { title: game.i18n.localize("OSE.dialog.deleteItem") },
    content: game.i18n.format("OSE.dialog.confirmDeleteItem", { name: item.name }),
    yes: {
      default: false,
      callback: () => removeItemFromActor(sheet.actor, item),
    },
    defaultYes: false,
  });

export const createItem = (sheet, target) => {
  const header = target;
  const { treasure, type, lvl } = header.dataset;
  const buildItem = (t, name) => ({
    name: name || `New ${t.capitalize()}`,
    type: t,
  });

  if (type === "choice") {
    const choices = header.dataset.choices.split(",");
    return chooseItemType(choices).then((dialogInput) => {
      const itemData = buildItem(dialogInput.type, dialogInput.name);
      return sheet.actor.createEmbeddedDocuments("Item", [itemData], {});
    });
  }
  const itemData = buildItem(type);
  if (treasure) itemData.system = { treasure: true };
  if (type === "spell") itemData.system = lvl ? { lvl } : { lvl: 1 };
  return sheet.actor.createEmbeddedDocuments("Item", [itemData], {});
};
