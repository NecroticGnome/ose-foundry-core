/**
 * @file Contains tests for Item Data Model.
 */
// eslint-disable-next-line prettier/prettier, import/no-cycle
import type { QuenchMethods } from "../../../e2e";
import {
  cleanUpActorsByKey,
  cleanUpWorldItems,
  closeV2Dialogs,
  createActorTestItem,
  createMockActorKey,
  createWorldTestItem,
  getActiveNotifications,
  openV2Dialogs,
  trashChat,
  waitFor,
  waitForInput,
  waitUntil,
} from "../../../e2e/testUtils";
import { getRollMode, setRollMode } from "../../helpers-message-mode";
import OseItem from "../entity";

export const key = "ose.item.entity";
export const options = { displayName: "OSE: Item: Entity" };

const createMockActor = async (data: object = {}) => createMockActorKey("character", data, key);

export default ({ describe, it, expect, after, beforeEach, assert }: QuenchMethods) => {
  const itemTypes = new Set(["spell", "ability", "armor", "weapon", "item", "container"]);

  const { defaultIcons } = OseItem;

  after(async () => {
    await cleanUpWorldItems();
  });

  describe("defaultIcons()", () => {
    it("There are 8 default icons", () => expect(Object.keys(defaultIcons).length).equal(8));

    itemTypes.forEach((type: string) => {
      it(`Has ${type} icon`, () => expect(defaultIcons[type]).is.not.undefined);
    });

    it("Asking for other items return null", () => expect(defaultIcons.non_existing).is.undefined);
  });

  describe("create()", () => {
    // Free the notification slots first: the "Can't create…" tests assert on the
    // visible list, which permanent notifications from earlier batches can fill.
    beforeEach(async () => {
      await ui.notifications?.clear();
    });

    const testItemCreate = async (type: string) => {
      const item = await createWorldTestItem(type);
      expect(item).is.not.undefined;
      expect(item?.img).equals(defaultIcons[type]);
      const itemName = item?.name;
      await item?.delete();
      await waitFor(() => !game.items?.find((o) => o.name === itemName));
      expect(game.items?.find((o) => o.name === itemName)).is.undefined;
    };

    it("Can create weapon OseItem", async () => {
      await testItemCreate("weapon");
    });
    it("Can create armor OseItem", async () => {
      await testItemCreate("armor");
    });
    it("Can create item OseItem", async () => {
      await testItemCreate("item");
    });
    it("Can create spell OseItem", async () => {
      await testItemCreate("spell");
    });
    it("Can create ability OseItem", async () => {
      await testItemCreate("ability");
    });
    it("Can create container OseItem", async () => {
      await testItemCreate("container");
    });

    // Requires chai-as-promised
    it("Can't create without name", async () => {
      const item = await OseItem.create({ type: "container" });
      await expect(item).is.undefined;
      expect(getActiveNotifications().map((li) => li?.textContent?.trim())).to.satisfy((arr: (string | undefined)[]) =>
        arr.some((s) => s?.includes("name: may not be undefined")),
      );
      await ui.notifications?.clear();
    });
    it("Can't create without type", async () => {
      const item = await OseItem.create({ name: "Test Item" });
      await expect(item).is.undefined;
      expect(getActiveNotifications().map((li) => li?.textContent?.trim())).to.satisfy((arr: (string | undefined)[]) =>
        arr.some((s) => s?.includes("type: may not be undefined")),
      );
      await ui.notifications?.clear();
    });
    it("Can't create without acceptable type", async () => {
      const item = await OseItem.create({ name: "Test Item", type: "TEST" });
      await expect(item).is.undefined;
      expect(getActiveNotifications().map((li) => li?.textContent?.trim())).to.satisfy((arr: (string | undefined)[]) =>
        arr.some((s) => s?.includes('type: "TEST" is not a valid type for the Item Document class')),
      );
      await ui.notifications?.clear();
    });
  });

  // @todo: How to test?
  describe("prepareData()", () => {});

  describe("prepareDerivedData()", () => {
    it("has the expected fields", async () => {
      const item = (await createWorldTestItem("weapon")) as OseItem;
      expect(item?.system.enrichedDescription).not.undefined;
      await item?.delete();
    });
  });

  // @todo: How to mock html?
  describe("chatListeners(html)", () => {
    it("Correctly binds _onChatCardAction to element", () => {});
    it("Correctly binds _onChatCardToggleContent to element", () => {});
  });

  /// @todo: How to test?
  describe("getChatData(htmlOptions)", () => {
    it("Weapon with tags correctly stored in item.system.properties", () => {});
    it("Spell stores class, level, range, and duration in item.system.properties", () => {});
    it('Equipped item stores "Equipped" in item.system.properties', () => {});
    it("Properly returns itemData", () => {});
  });

  describe("rollWeapon(options)", () => {
    it("Actor with melee & missile weapon renders dialog", async () => {
      const actor: OseActor = await createMockActor();
      await createActorTestItem(actor, "weapon");
      const weapon: OseItem = actor?.items.contents[0];
      await weapon?.update({ system: { melee: true, missile: true } });
      const result = weapon.rollWeapon();
      await waitForInput();
      await actor.delete();
      expect(openV2Dialogs().length).equal(1);
      assert(result);
      await closeV2Dialogs();
      await waitForInput();
      await waitForInput();
      await waitForInput();
      expect(openV2Dialogs().length).equal(0);
    });

    it("Actor with weapon with ", async () => {
      const actor: OseActor = await createMockActor();
      await createActorTestItem(actor, "weapon");
      const weapon: OseItem = actor?.items.contents[0];
      await weapon?.update({ system: { missile: true, melee: false } });
      const result = weapon.rollWeapon();
      await actor.delete();
      assert(result);
    });
  });

  describe("rollFormula(options)", () => {
    it("Missing item.system.roll throws error", async () => {
      const item: OseItem = await createWorldTestItem("item");
      try {
        await item.rollFormula();
      } catch (error: unknown) {
        const err = error as Error;
        expect(err.name).equal("Error");
      }
    });
    it("Casting a spell trigger a dialog", async () => {
      const item: OseItem = await createWorldTestItem("spell");
      await item.update({ system: { roll: "1d20+12" } });
      await item.rollFormula();
      await waitForInput();
      await waitForInput();
      await waitForInput();
      expect(openV2Dialogs().length).equal(1);
      await closeV2Dialogs();
      await trashChat();
    });
    it("A OseDice.Roll is returned from method", async () => {
      const item: OseItem = await createWorldTestItem("spell");
      await item.update({ system: { roll: "1d20+12" } });
      const result: Roll | undefined = await item.rollFormula();
      assert(result instanceof Roll);
    });
    it("An invalid formula warns instead of rolling", async () => {
      await ui.notifications?.clear();
      const item: OseItem = await createWorldTestItem("spell");
      await item.update({ system: { roll: "(@casterLevel)d6 Creatures" } });
      expect(await item.rollFormula()).is.undefined;
      expect(getActiveNotifications().map((li) => li?.textContent ?? "")).to.satisfy((arr: string[]) =>
        arr.some((s) => s.includes("(@casterLevel)d6 Creatures")),
      );
      await ui.notifications?.clear();
    });
  });

  describe("spendSpell()", () => {
    it("Calling using non-spell item throws an error", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      try {
        await item.spendSpell();
      } catch (error: unknown) {
        expect(error.name).equal("Error");
      }
    });
    it("Calling function reduces item.system.cast by one", async () => {
      const item: OseItem = await createWorldTestItem("spell");
      const initialSlots: number = 3;
      await item.update({ system: { cast: initialSlots } });
      await item.spendSpell();
      expect(item?.system?.cast).equal(initialSlots - 1);
    });
  });

  describe("ose.preSpendSpell hook", () => {
    it("can keep the memorised spell", async () => {
      const item: OseItem = await createWorldTestItem("spell");
      await item.update({ system: { cast: 2 } });
      const id = Hooks.on("ose.preSpendSpell", (_spell, config) => {
        config.consume = false;
      });
      await item.spendSpell();
      Hooks.off("ose.preSpendSpell", id);
      expect(item.system.cast).equal(2);
    });

    it("can cancel the cast", async () => {
      const item: OseItem = await createWorldTestItem("spell");
      await item.update({ system: { cast: 2 } });
      const id = Hooks.on("ose.preSpendSpell", () => false);
      await item.spendSpell();
      Hooks.off("ose.preSpendSpell", id);
      expect(item.system.cast).equal(2);
    });
  });

  describe("_getRollTag(data)", () => {
    it("Data provided without a roll key returns void", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      // eslint-disable-next-line no-underscore-dangle
      const tag = item._getRollTag({});
      expect(tag).to.be.undefined;
    });
    it("Returns ab object with value containing roll-info", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      // eslint-disable-next-line no-underscore-dangle
      const tag = item._getRollTag({ roll: "1d12+4" });
      expect(tag).not.to.be.undefined;
      expect(tag?.label).equal("Roll 1d12+4");
    });
  });

  describe("_getSaveTag(data)", () => {
    it("Data provided without a save key returns void", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      // eslint-disable-next-line no-underscore-dangle
      const tag = item._getSaveTag({});
      expect(tag).to.be.undefined;
    });
    it("Returns an object with two keys; label and icon", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      // eslint-disable-next-line no-underscore-dangle
      const tag = item._getSaveTag({ save: "death" });
      expect(tag).not.to.be.undefined;
      expect(tag?.label).equal("Death Poison");
      expect(tag?.icon).equal("fa-skull");
    });
  });

  describe("pushManualTag(values)", () => {
    const testPushManualTag = async (
      item: OseItem,
      tag: string,
      itemTagData: { label: string; title: string; value: string },
      // eslint-disable-next-line unicorn/consistent-function-scoping
    ) => {
      expect(item?.system?.tags.length).equal(0);
      await item?.pushManualTag([tag]);
      expect(item?.system?.tags.length).equal(1);
      const itemTag = item?.system?.tags?.pop();
      expect(itemTag.label).equal(itemTagData.label);
      expect(itemTag.title).equal(itemTagData.title);
      expect(itemTag.value).equal(itemTagData.value);
    };

    // eslint-disable-next-line unicorn/consistent-function-scoping
    const pushManualTag = async (item: OseItem, tag: string) => {
      expect(item?.system?.tags.length).equal(0);
      await item?.pushManualTag([tag]);
    };

    const testSystemBooleans = (item: OseItem, flags: { melee: boolean; slow: boolean; missile: boolean }) => {
      expect(item.system.melee).equal(flags.melee);
      expect(item.system.slow).equal(flags.slow);
      expect(item.system.missile).equal(flags.missile);
    };

    it("Provided value without () adds value to all keys", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      await testPushManualTag(item, "test", {
        label: "test",
        title: "test",
        value: "test",
      });
      item.delete();
    });
    it("Provided values have tags within () added to array as title", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      await testPushManualTag(item, "test (test2)", {
        label: "test",
        title: "test2",
        value: "test",
      });
      item.delete();
    });

    // Default
    it("Weapons are automatically melee", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      testSystemBooleans(item, { melee: true, slow: false, missile: false });
      await item?.delete();
    });

    // Boolean tags
    const booleanTags = new Set([CONFIG.OSE.tags.melee, CONFIG.OSE.tags.slow, CONFIG.OSE.tags.missile]);

    booleanTags.forEach((t) => {
      it(`"${t}" tag activates the boolean but not a tag`, async () => {
        const item: OseItem = await createWorldTestItem("weapon");
        await pushManualTag(item, t);
        testSystemBooleans(item, {
          melee: true,
          slow: t === CONFIG.OSE.tags.slow,
          missile: t === CONFIG.OSE.tags.missile,
        });
        item.delete();
      });
      it(`"${t.toUpperCase()}" tag activates the boolean but not a tag`, async () => {
        const item: OseItem = await createWorldTestItem("weapon");
        await pushManualTag(item, t.toUpperCase());
        testSystemBooleans(item, {
          melee: true,
          slow: t.toLowerCase() === CONFIG.OSE.tags.slow.toLowerCase(),
          missile: t.toLowerCase() === CONFIG.OSE.tags.missile.toLowerCase(),
        });
        item.delete();
      });
      it(`"Test (${t})" tags activates the boolean and adds a tag`, async () => {
        const item: OseItem = await createWorldTestItem("weapon");
        await testPushManualTag(item, `Test (${t})`, {
          label: "Test",
          title: t,
          value: "Test",
        });
        testSystemBooleans(item, {
          melee: true,
          slow: t === CONFIG.OSE.tags.slow,
          missile: t === CONFIG.OSE.tags.missile,
        });
        item.delete();
      });
      it(`"Test (${t.toUpperCase()})" tags activates the boolean and adds a tag`, async () => {
        const item: OseItem = await createWorldTestItem("weapon");
        await testPushManualTag(item, `Test (${t.toUpperCase()})`, {
          label: "Test",
          title: t.toUpperCase(),
          value: "Test",
        });
        testSystemBooleans(item, {
          melee: true,
          slow: t.toLowerCase() === CONFIG.OSE.tags.slow.toLowerCase(),
          missile: t.toLowerCase() === CONFIG.OSE.tags.missile.toLowerCase(),
        });
        item.delete();
      });
    });
  });

  describe("popManualTag(value)", () => {
    it("Item without system.tags return undefined", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      expect(item.system.tags.length).equal(0);
      const poppedTag = await item.popManualTag("test");
      expect(poppedTag).equal(undefined);
    });
    it("Tags matching input value are removed from item.system.tags", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      expect(item.system.tags.length).equal(0);

      await item.pushManualTag(["test", "test2"]);
      expect(item.system.tags.length).equal(2);

      await item.popManualTag("test");
      expect(item.system.tags.length).equal(1);
      expect(item.system.tags.pop().title).equal("test2");
    });
  });

  describe("getAutoTagList()", () => {
    it("Container does nothing", async () => {
      const item: OseItem = await createWorldTestItem("container");
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(0);
      item.delete();
    });
    it("Item does nothing", async () => {
      const item: OseItem = await createWorldTestItem("item");
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(0);
      item.delete();
    });
    it("Weapon has damage label applied", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(1);
      expect(tagList[0].icon).equal("fa-tint");
      expect(tagList[0].label).equal("1d6");
      item.delete();
    });
    it("Missile weapon has ranges applied", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      await item.pushManualTag([CONFIG.OSE.tags.missile]);
      assert(item.system.missile);
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(2);
      expect(tagList[0].icon).equal("fa-tint");
      expect(tagList[0].label).equal("1d6");
      expect(tagList[1].icon).equal("fa-bullseye");
      expect(tagList[1].label).equal("0/0/0");
      item.delete();
    });
    it("Manual weapon tags are applied", async () => {
      const item: OseItem = await createWorldTestItem("weapon");
      await item.pushManualTag(["Test"]);
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(2);
      expect(tagList[0].icon).equal("fa-tint");
      expect(tagList[0].label).equal("1d6");
      expect(tagList[1].label).equal("Test");
      item.delete();
    });
    it("Default Armor has armor type applied", async () => {
      const item: OseItem = await createWorldTestItem("armor");
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(1);
      expect(tagList[0].icon).equal("fa-tshirt");
      expect(tagList[0].label).equal("Light");
      item.delete();
    });
    it("Heavy Armor has armor type applied", async () => {
      const item: OseItem = await createWorldTestItem("armor");
      await item.update({ system: { type: "heavy" } });
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(1);
      expect(tagList[0].icon).equal("fa-tshirt");
      expect(tagList[0].label).equal("Heavy");
      item.delete();
    });
    it("Spells have class, range, and duration applied", async () => {
      const item: OseItem = await createWorldTestItem("spell");
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(3);
      expect(tagList[0].label).equal("Magic-User");
      expect(tagList[1].label).equal("");
      expect(tagList[2].label).equal("");
      item.delete();
    });
    it("Abilities have requirements applied", async () => {
      const item: OseItem = await createWorldTestItem("ability");
      await item.update({ system: { requirements: "alice,bob" } });
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(2);
      expect(tagList[0].label).equal("alice");
      expect(tagList[1].label).equal("bob");
      item.delete();
    });
    it("If rollTag exists, it is applied", async () => {
      const item: OseItem = await createWorldTestItem("spell");
      await item.update({ system: { roll: "1d20+12" } });
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(4);
      expect(tagList[3].label).equal("Roll 1d20+12");
      item.delete();
    });
    it("If saveTag exists, it is applied", async () => {
      const item: OseItem = await createWorldTestItem("spell");
      await item.update({ system: { save: "death" } });
      const tagList = item.getAutoTagList();
      expect(tagList.length).equal(4);
      expect(tagList[3].label).equal("Death Poison");
      expect(tagList[3].icon).equal("fa-skull");
      item.delete();
    });
  });

  // @todo How to test?
  describe("roll(options)", () => {
    it("Item of weapon type activates rollWeapon", async () => {});
    it("Item of spell type activates spendSpell", () => {});
    it("Item of ability type activates rollFormula if it has associated item.system.roll", () => {});
    it("Item of ability type shows chat card if no item.system.roll associated", () => {});
    it("Item of item type shows chat card", () => {});
    it("Item of armor type shows chat card", () => {});
  });

  describe("show()", () => {
    beforeEach(async () => {
      await trashChat();
    });

    after(async () => {
      game.items?.filter((o) => o?.name?.indexOf("Test Weapon Item ") >= 0 || false).forEach(async (i) => i.delete());
      await trashChat();
    });

    // eslint-disable-next-line unicorn/consistent-function-scoping
    const rollMessageTest = async (rollMode: string) => {
      assert(["publicroll", "gmroll", "blindroll", "selfroll"].includes(rollMode));
      expect(game.messages?.size).equal(0);
      await setRollMode(rollMode);
      expect(getRollMode()).equal(rollMode);
      const item: OseItem = await createWorldTestItem("weapon");
      await item?.show();
      expect(game.messages?.size).equal(1);
      const chatMessage = game.messages?.contents.pop();
      expect(chatMessage?.blind).equal(rollMode === "blindroll");
      expect(chatMessage?.style).equal(0);
      if (rollMode === "publicroll") {
        expect(chatMessage?.whisper?.length).equal(0);
      } else {
        chatMessage?.whisper?.forEach((o: string) => {
          // eslint-disable-next-line no-underscore-dangle
          assert(game.users?.find((u: User) => u._id === o)?.isGM);
        });
      }
      await item?.delete();
    };

    it("Private GM Roll whispers chat message to GM", async () => {
      await rollMessageTest("gmroll");
    });

    it("Blindroll whispers chat message to GM and is blind", async () => {
      await rollMessageTest("blindroll");
    });

    it("Selfroll whispers chat message to user", async () => {
      await rollMessageTest("selfroll");
    });
    it("Public messages is not a whisper and is not blind", async () => {
      await rollMessageTest("publicroll");
    });
  });

  describe("_onChatCardToggleContent(event)", () => {
    const key = "ose.item.entity.chat-toggle";
    const lastCard = async () => {
      await waitUntil(() => (game.messages?.size ?? 0) > 0);
      const id = game.messages?.contents.at(-1)?.id;
      await waitUntil(() => !!ui.chat.element?.querySelector(`[data-message-id="${id}"] .ose.chat-card`));
      return ui.chat.element.querySelector(`[data-message-id="${id}"] .ose.chat-card`) as HTMLElement;
    };
    const isHidden = (el: Element | null) => !!el && getComputedStyle(el).display === "none";

    beforeEach(async () => {
      ui.sidebar.changeTab("chat", "primary");
      await setRollMode("publicroll");
      await trashChat();
    });

    after(async () => {
      await cleanUpWorldItems();
      await cleanUpActorsByKey(key);
      await trashChat();
    });

    it("clicking an item card header collapses and then expands the card", async () => {
      const item: OseItem = await createWorldTestItem("item");
      await item.update({ system: { description: "<p>card body</p>" } });
      await item.show();
      const card = await lastCard();
      const header = card.querySelector(".chat-header") as HTMLElement;
      const content = card.querySelector(".card-content");

      header.click();
      await waitUntil(() => isHidden(content));
      expect(isHidden(content)).is.true;
      expect(isHidden(header)).is.false;

      header.click();
      await waitUntil(() => !isHidden(content));
      expect(isHidden(content)).is.false;
    });

    it("shows the item's image and the speaker's portrait (issue #165)", async () => {
      const actor = (await createMockActorKey("character", { img: "icons/svg/mystery-man.svg" }, key)) as OseActor;
      const [item] = (await actor.createEmbeddedDocuments("Item", [
        { name: "Sword", type: "weapon", img: "icons/svg/sword.svg" },
      ])) as OseItem[];
      await item.show();
      const card = await lastCard();
      expect(card.querySelector(".chat-item-img")?.getAttribute("src")).equal("icons/svg/sword.svg");
      const portrait = card.querySelector(".chat-img") as HTMLElement;
      expect(portrait.style.backgroundImage).contain("mystery-man.svg");
      expect(portrait.getBoundingClientRect().height).greaterThan(0);
    });

    it("shows the speaker's portrait on a roll card without an item", async () => {
      const actor = (await createMockActorKey("character", { img: "icons/svg/mystery-man.svg" }, key)) as OseActor;
      await actor.rollSave("death", { fastForward: true });
      const card = await lastCard();
      expect(card.querySelector(".chat-item-img")).null;
      expect((card.querySelector(".chat-img") as HTMLElement).getBoundingClientRect().height).greaterThan(0);
    });

    it("clicking a roll card header does not collapse it", async () => {
      const actor = (await createMockActorKey("character", {}, key)) as OseActor;
      await actor.rollSave("death", { fastForward: true });
      const card = await lastCard();

      (card.querySelector(".chat-header") as HTMLElement).click();
      await waitForInput();
      expect(card.classList.contains("collapsed")).is.false;
    });

    it("clicking the card body does not collapse it", async () => {
      const item: OseItem = await createWorldTestItem("item");
      await item.update({ system: { description: "<p>card body</p>" } });
      await item.show();
      const card = await lastCard();

      (card.querySelector(".card-content") as HTMLElement).click();
      await waitForInput();
      expect(card.classList.contains("collapsed")).is.false;
    });
  });
  describe("_onChatCardAction(event)", () => {});

  // @todo: How to mock?
  describe("_getChatCardActor(card)", () => {
    it("Returns actor if tokenId is properly set", () => {});
    it("Returns actor if actorId is properly set", () => {});
    it("Returns null if neither tokenId nor actorId is properly set", () => {});
  });

  // @todo: How to mock?
  describe("_getChatCardTargets(card)", () => {});
};
