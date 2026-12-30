// eslint-disable-next-line eslint-comments/disable-enable-pair

/* eslint-disable simple-import-sort/imports */

import type * as e2e from "../../../e2e";
import {
  cleanUpActorsByKey,
  cleanUpCompendium,
  cleanUpScenes,
  cleanUpWorldItems,
  createMockActorKey,
  createMockCompendium,
  createMockScene,
  createWorldTestItem,
  itemTypes,
  rollSpecificNumber,
  trashChat,
  waitForInput,
  waitUntil,
} from "../../../e2e/testUtils";
/**
 * @file Contains tests for Actor Entity.
 */
import type { ExplorationSkill } from "../../config";
// eslint-disable-next-line import/no-cycle
import OseItem from "../../item/entity";
import OseActor from "../entity";

export const key = "ose.actor.entity";
export const options = {
  displayName: "OSE: Actor: Entity",
  preSelected: true,
};

const createMockActor = async (type: string) =>
  OseActor.create({
    name: `Test Actor ${key}`,
    type,
  });

export default ({ describe, it, expect, after, afterEach, before, beforeEach, assert }: e2e.QuenchMethods) => {
  afterEach(async () => {
    await trashChat();
    cleanUpActorsByKey(key);
    cleanUpWorldItems();
  });

  describe("update(data, options)", () => {
    // Armor class values cannot be modified directly as they are derived from
    // armor, shield, and modifier values.
    it("AAC to AC", async () => {
      const actor = await createMockActor("character");
      expect(actor?.system.ac.value).equal(12);
      expect(actor?.system.aac.value).equal(7);
      await actor?.update({ "system.ac.mod": 1 });
      expect(actor?.system.ac.value).equal(11);
      expect(actor?.system.aac.value).equal(19 - 11);
      await actor?.update({ "system.ac.mod": 2 });
      expect(actor?.system.ac.value).equal(10);
      expect(actor?.system.aac.value).equal(19 - 10);
      await actor?.update({ "system.ac.mod": -1 });
      expect(actor?.system.ac.value).equal(13);
      expect(actor?.system.aac.value).equal(19 - 13);
    });

    it("AC to AAC", async () => {
      const actor = await createMockActor("character");
      expect(actor?.system.ac.value).equal(12);
      expect(actor?.system.aac.value).equal(7);
      await actor?.update({ "system.aac.mod": 1 });
      expect(actor?.system.aac.value).equal(8);
      expect(actor?.system.ac.value).equal(19 - 8);
      await actor?.update({ "system.aac.mod": 2 });
      expect(actor?.system.aac.value).equal(9);
      expect(actor?.system.ac.value).equal(19 - 9);
      await actor?.update({ "system.aac.mod": -1 });
      expect(actor?.system.aac.value).equal(6);
      expect(actor?.system.ac.value).equal(19 - 6);
    });

    it("THAC0 to BBA", async () => {
      const actor = await createMockActor("character");
      expect(actor?.system.thac0.value).equal(19);
      expect(actor?.system.thac0.bba).equal(0);
      await actor?.update({ "system.thac0.value": 15 });
      expect(actor?.system.thac0.value).equal(15);
      expect(actor?.system.thac0.bba).equal(19 - 15);
    });

    it("BBA to THAC0", async () => {
      const actor = await createMockActor("character");
      expect(actor?.system.thac0.value).equal(19);
      expect(actor?.system.thac0.bba).equal(0);
      await actor?.update({ "system.thac0.bba": 15 });
      expect(actor?.system.thac0.bba).equal(15);
      expect(actor?.system.thac0.value).equal(19 - 15);
    });
  });

  describe("createEmbeddedDocuments(embeddedName, data, context)", () => {
    after(async () => {
      // Guard each delete: tests may have already removed their world item, and
      // async re-renders can race a second delete. Re-fetch by id and skip if
      // it's already gone so cleanup is idempotent.
      const stale = game.items?.filter((i) => i?.name?.indexOf(`Test ${key}`) >= 0) ?? [];
      for (const i of stale) {
        if (game.items?.get(i.id)) await i.delete();
      }
    });
    itemTypes.forEach((itemType) => {
      it(`Creates ${itemType.capitalize()} with correct default icon`, async () => {
        const actor = await createMockActor("character");
        const item = (await OseItem.create({
          name: `Test ${key} ${itemType.capitalize()}`,
          type: itemType,
        })) as OseItem;
        await actor?.createEmbeddedDocuments("Item", [item]);
        const actorItem = actor?.items.getName(item?.name);
        expect(actorItem?.img).equal(OseItem.defaultIcons[itemType]);
        // Await the world-item delete so it can't race the `after` cleanup.
        if (item?.id && game.items?.get(item.id)) await item.delete();
      });
    });
  });

  describe("getExperience(value, options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("Adding positive XP adds to experience", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(actor?.system.details.xp.value).equal(0);
      expect(game.messages?.size).equal(0);
      await actor?.getExperience(10);
      expect(actor?.system.details.xp.value).equal(10);
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });

    it("Adding negative XP subtracts from experience", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(actor?.system.details.xp.value).equal(0);
      expect(game.messages?.size).equal(0);
      await actor?.getExperience(-10);
      expect(actor?.system.details.xp.value).equal(-10);
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });

    it("Adding positive XP adds to experience modified by bonus", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor?.update({ system: { details: { xp: { bonus: 10 } } } });
      expect(actor?.system.details.xp.value).equal(0);
      expect(game.messages?.size).equal(0);
      await actor?.getExperience(10);
      expect(actor?.system.details.xp.value).equal(11);
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });
  });

  describe("class items: getExperience, levelUp", () => {
    const saves = { death: 12, wand: 13, paralysis: 14, breath: 15, spell: 16 };
    const row = (xp: number, hd: string, hdcon = true) => ({ xp, hd, hdcon, thac0: 19, bba: 0, saves, spellSlots: {} });
    const cls = (name: string, system: object) => ({ name, type: "class", system });
    let multipleClasses: boolean;

    before(() => {
      multipleClasses = game.settings.get(game.system.id, "multipleClasses");
    });

    afterEach(async () => {
      await trashChat();
      await game.settings.set(game.system.id, "multipleClasses", multipleClasses);
    });

    it("adds XP to the class with its own bonus", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      const [fighter] = await actor.createEmbeddedDocuments("Item", [
        cls("Fighter", { levels: [row(0, "1d8"), row(2000, "2d8")], xpBonusOverride: 10 }),
      ]);
      await actor.getExperience(1000);
      expect(fighter?.system.xp).equal(1100);
      expect(actor.system.details.xp.value).equal(1100);
      await actor.delete();
    });

    it("splits XP between classes, remainder to the first", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.createEmbeddedDocuments("Item", [
        { ...cls("Fighter", { levels: [row(0, "1d8")], xpBonusOverride: 10 }), sort: 1 },
        { ...cls("Magic-User", { levels: [row(0, "1d4")], xpBonusOverride: 0 }), sort: 2 },
      ]);
      // Creation order isn't guaranteed; look items up by name.
      const [a, b] = [actor.items.getName("Fighter"), actor.items.getName("Magic-User")];
      await actor.getExperience(1001);
      expect(a?.system.xp).equal(551);
      expect(b?.system.xp).equal(500);
      await actor.delete();
    });

    it("levels up with a fixed hit point gain", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ "system.hp.max": 40, "system.hp.value": 40 });
      const [fighter] = await actor.createEmbeddedDocuments("Item", [
        cls("Fighter", { level: 1, xp: 600, levels: [row(0, "9d8"), row(500, "9d8+2", false)] }),
      ]);
      await actor.levelUp(fighter);
      expect(fighter?.system.level).equal(2);
      expect(actor.system.hp.max).equal(42);
      expect(actor.system.hp.value).equal(42);
      const card = game.messages?.contents.at(-1);
      expect(card?.content).contain("40 → 42");
      await card?.delete();
      await actor.delete();
    });

    it("divides level-up hit points between classes and keeps the fraction", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ "system.hp.max": 10, "system.hp.value": 10 });
      await actor.createEmbeddedDocuments("Item", [
        cls("Fighter", { level: 1, xp: 600, levels: [row(0, "9d8"), row(500, "9d8+3", false)] }),
        cls("Thief", { level: 1, xp: 600, levels: [row(0, "9d4"), row(500, "9d4+1", false)] }),
      ]);
      const [fighter, thief] = [actor.items.getName("Fighter"), actor.items.getName("Thief")];
      await actor.levelUp(fighter);
      expect(actor.system.hp.max).equal(11);
      expect(actor.system.hp.fraction).equal(0.5);
      await actor.levelUp(thief);
      expect(actor.system.hp.max).equal(12);
      expect(actor.system.hp.fraction).equal(0);
      await actor.delete();
    });

    it("replaces default hit points with the first class's roll", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ "system.hp.max": 20, "system.hp.value": 20 });
      const [fighter] = await actor.createEmbeddedDocuments("Item", [
        cls("Fighter", { hitDie: "1d1", levels: [row(0, "1d1")] }),
      ]);
      await actor.rollStartingHp(fighter, 1);
      expect(actor.system.hp.max).equal(1);
      expect(actor.system.hp.value).equal(1);
      await actor.delete();
    });

    it("re-rolls 1s and 2s for 1st level hit points when the rule is on", async () => {
      const setting = game.settings.get(game.system.id, "rerollLowHitDice");
      await game.settings.set(game.system.id, "rerollLowHitDice", true);
      const actor = (await createMockActor("character")) as OseActor;
      try {
        const [fighter] = await actor.createEmbeddedDocuments("Item", [
          cls("Fighter", { hitDie: "1d8", levels: [row(0, "1d8"), row(2000, "2d8")] }),
        ]);
        const hp = await actor.rollStartingHp(fighter, 2);
        expect(hp.dice[0].formula).contain("1d8rr<3");
        expect(hp.dice[1].formula).not.contain("rr");
        expect(hp.rolls[0]).gte(3);
      } finally {
        await game.settings.set(game.system.id, "rerollLowHitDice", setting);
        await actor.delete();
      }
    });

    it("lets modules adjust starting hit points before they apply", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ "system.hp.max": 4, "system.hp.value": 4 });
      const [fighter] = await actor.createEmbeddedDocuments("Item", [
        cls("Fighter", { hitDie: "1d1", levels: [row(0, "1d1")] }),
      ]);
      const id = Hooks.on("ose.preApplyStartingHp", (_actor, _cls, update) => {
        update["system.hp.max"] = 4;
        update["system.hp.value"] = 4;
      });
      await actor.rollStartingHp(fighter, 1);
      Hooks.off("ose.preApplyStartingHp", id);
      expect(actor.system.hp.max).equal(4);
      await actor.delete();
    });

    it("posts the stats a new class changed", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ "system.hp.max": 6, "system.hp.value": 6 });
      const before = actor.classStats();
      await actor.createEmbeddedDocuments("Item", [cls("Thief", { hitDie: "1d1", levels: [row(0, "1d4")] })]);
      const thief = actor.items.getName("Thief");
      const hp = await actor.rollStartingHp(thief, 1);
      const message = await actor.postClassChanges(thief, before, hp);
      expect(message?.content).contain("6 → 1");
      expect(message?.content).contain("0 → 12");
      await message?.delete();
      await actor.delete();
    });

    it("divides starting hit points for an added class", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ "system.hp.max": 6, "system.hp.value": 6 });
      await actor.createEmbeddedDocuments("Item", [
        cls("Fighter", { levels: [row(0, "1d8")] }),
        cls("Thief", { hitDie: "1d1", levels: [row(0, "1d4")] }),
      ]);
      const thief = actor.items.getName("Thief");
      await actor.rollStartingHp(thief, 1);
      // (6 + 1) / 2
      expect(actor.system.hp.max).equal(3);
      expect(actor.system.hp.fraction).equal(0.5);
      await actor.delete();
    });

    it("does nothing at the top of the table", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      const [fighter] = await actor.createEmbeddedDocuments("Item", [cls("Fighter", { levels: [row(0, "1d8")] })]);
      await actor.levelUp(fighter);
      expect(fighter?.system.level).equal(1);
      await actor.delete();
    });
  });

  describe("addClass and setRace", () => {
    const saves = { death: 12, wand: 13, paralysis: 14, breath: 15, spell: 16 };
    const row = (xp: number) => ({ xp, hd: "1d1", hdcon: true, thac0: 19, bba: 0, saves, spellSlots: {} });
    const levels = [row(0), row(2000), row(4000)];
    let prompt: boolean;

    before(() => {
      prompt = game.settings.get(game.system.id, "promptAddClassAbilities");
    });

    afterEach(async () => {
      await trashChat();
      await cleanUpWorldItems();
      await game.settings.set(game.system.id, "promptAddClassAbilities", prompt);
    });

    it("starts a class at a level with the table's XP, rolled hit points and a chat card", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ "system.hp.max": 20, "system.hp.value": 20 });
      const cls = await actor.addClass(
        { name: "Fighter", type: "class", system: { hitDie: "1d1", levels, languages: ["Common", "Dwarvish"] } },
        { level: 2, rollHp: true },
      );
      expect(cls?.system.level).equal(2);
      expect(cls?.system.xp).equal(2000);
      expect(actor.system.hp.max).equal(2);
      expect(actor.system.languages.value).deep.equal(["Common", "Dwarvish"]);
      await waitUntil(() => game.messages?.size === 1);
      await actor.delete();
    });

    it("refuses to add a class or race to a monster", async () => {
      const monster = await createMockActor("monster");
      let error: unknown;
      await monster.addClass({ name: "Fighter", type: "class", system: { levels } }).catch((e) => (error = e));
      expect(error).instanceOf(Error);
      error = undefined;
      await monster.setRace({ name: "Dwarf", type: "race", system: {} }).catch((e) => (error = e));
      expect(error).instanceOf(Error);
      expect(monster.items.size).equal(0);
      await monster.delete();
    });

    it("replaces a class, carrying its level and XP over", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      const [fighter] = await actor.createEmbeddedDocuments("Item", [
        { name: "Fighter", type: "class", system: { level: 2, xp: 2500, levels } },
      ]);
      const thief = await actor.addClass({ name: "Thief", type: "class", system: { levels } }, { replace: fighter });
      expect(actor.items.filter((i) => i.type === "class").map((i) => i.name)).deep.equal(["Thief"]);
      expect(thief?.system.level).equal(2);
      expect(thief?.system.xp).equal(2500);
      await actor.delete();
    });

    it("grants abilities without asking, even when the prompt setting is off", async () => {
      await game.settings.set(game.system.id, "promptAddClassAbilities", false);
      const ability = await createWorldTestItem("ability", "Backstab");
      const actor = (await createMockActor("character")) as OseActor;
      const thief = await actor.addClass({
        name: "Thief",
        type: "class",
        system: { levels, abilities: [{ uuid: ability?.uuid, level: 1 }] },
      });
      await actor.offerAbilities(thief, 1, { confirm: false });
      expect(actor.items.getName("Backstab")?.type).equal("ability");
      await actor.delete();
    });

    it("replaces the race and its languages, disabling its modifiers when the scores already include them", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ "system.languages.value": ["Gnoll"], "system.details.alignment": "Lawful" });
      await actor.createEmbeddedDocuments("Item", [{ name: "Halfling", type: "race" }]);
      const scope = game.system.id;
      const race = await actor.setRace(
        {
          name: "Dwarf",
          type: "race",
          system: { languages: ["Common", "Dwarvish", "Alignment"] },
          effects: [{ name: "Modifiers", flags: { [scope]: { raceModifiers: true } } }],
        },
        { modifiersIncluded: true },
      );
      expect(actor.items.filter((i) => i.type === "race").map((i) => i.name)).deep.equal(["Dwarf"]);
      expect(race?.effects.contents[0]?.disabled).equal(true);
      expect(actor.system.languages.value).deep.equal(["Common", "Dwarvish", "Lawful"]);
      await actor.delete();
    });
  });

  describe("_preCreate(data, options, user)", () => {
    it("New character's prototypeToken actorLink defaults to true", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(actor.prototypeToken.actorLink).equal(true);
    });

    it("New monster's prototypeToken actorLink defaults to false", async () => {
      const actor = (await createMockActor("monster")) as OseActor;
      expect(actor.prototypeToken.actorLink).equal(false);
    });

    it("Character from compendium does not have defaults applied on import", async () => {
      const compendium = await createMockCompendium("Actor");
      const actor = await createMockActorKey("character", { "prototypeToken.actorLink": false }, key);

      // Import Actor into Compendium and remove source actor
      const actorInCompendium = await compendium.importDocument(actor);
      await cleanUpActorsByKey(key);

      // Import Compendium Actor into world
      const importedActor = await game.actors.importFromCompendium(compendium, actorInCompendium.id);

      // Perform test
      expect(importedActor.prototypeToken.actorLink).equal(false);
    });

    after(async () => {
      await cleanUpCompendium();
      await cleanUpActorsByKey(key);
    });
  });

  describe("isNew()", () => {
    it("character", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(actor?.isNew()).equal(true);
      await actor?.delete();
    });

    it("monster", async () => {
      const actor = (await createMockActor("monster")) as OseActor;
      expect(actor?.isNew()).equal(true);
      await actor?.delete();
    });
  });

  describe("generateSave(hd)", async () => {
    const saves = [
      {
        low: -99,
        high: 1,
        death: 14,
        wands: 15,
        paralysis: 16,
        breath: 17,
        spell: 18,
      },
      {
        low: 1,
        high: 3,
        death: 12,
        wands: 13,
        paralysis: 14,
        breath: 15,
        spell: 16,
      },
      {
        low: 4,
        high: 6,
        death: 10,
        wands: 11,
        paralysis: 12,
        breath: 13,
        spell: 14,
      },
      {
        low: 7,
        high: 9,
        death: 8,
        wands: 9,
        paralysis: 10,
        breath: 10,
        spell: 12,
      },
      {
        low: 10,
        high: 12,
        death: 6,
        wands: 7,
        paralysis: 8,
        breath: 8,
        spell: 10,
      },
      {
        low: 10,
        high: 12,
        death: 6,
        wands: 7,
        paralysis: 8,
        breath: 8,
        spell: 10,
      },
      {
        low: 13,
        high: 15,
        death: 4,
        wands: 5,
        paralysis: 6,
        breath: 5,
        spell: 8,
      },
      {
        low: 16,
        high: 18,
        death: 2,
        wands: 3,
        paralysis: 4,
        breath: 3,
        spell: 6,
      },
      {
        low: 19,
        high: 21,
        death: 2,
        wands: 2,
        paralysis: 2,
        breath: 2,
        spell: 4,
      },
      {
        low: 22,
        high: 99,
        death: 2,
        wands: 2,
        paralysis: 2,
        breath: 2,
        spell: 2,
      },
    ];

    const thac0 = [
      { low: -100, high: 0, value: 20 },
      { low: 0, high: 1, value: 19 },
      { low: 1, high: 2, value: 18 },
      { low: 2, high: 3, value: 17 },
      { low: 3, high: 4, value: 16 },
      { low: 4, high: 5, value: 15 },
      { low: 5, high: 6, value: 14 },
      { low: 6, high: 7, value: 13 },
      { low: 7, high: 9, value: 12 },
      { low: 9, high: 11, value: 11 },
      { low: 11, high: 13, value: 1 },
      { low: 13, high: 15, value: 9 },
      { low: 15, high: 17, value: 8 },
      { low: 17, high: 19, value: 7 },
      { low: 19, high: 21, value: 6 },
      { low: 21, high: 100, value: 5 },
    ];

    const scoreSpread = Array.from({ length: 23 }, (_el, idx) => idx + 1);

    const actor = (await createMockActor("monster")) as OseActor;

    scoreSpread.forEach((hd) => {
      const savesData = saves.find((s) => hd >= s.low && hd <= s.high);
      const thac0Data = thac0.find((s) => hd >= s.low && hd <= s.high);
      const thac0PlusData = thac0.find((s) => hd + 1 >= s.low && hd + 1 <= s.high);
      actor?.generateSave(`${hd}`);

      it(`hd ${hd} generates correct saves`, () => {
        expect(actor?.system.saves.death.value).equal(savesData?.death);
        expect(actor?.system.saves.wand.value).equal(savesData?.wands);
        expect(actor?.system.saves.paralysis.value).equal(savesData?.paralysis);
        expect(actor?.system.saves.breath.value).equal(savesData?.breath);
        expect(actor?.system.saves.spell.value).equal(savesData?.spell);
      });

      it(`hd ${hd} generates correct thac0`, () => {
        expect(actor?.system.thac0.value).equal(thac0Data?.value);
        expect(actor?.system.thac0.bba).equal(19 - thac0Data?.value);
      });

      actor?.generateSave(`${hd}+`);
      it(`hd ${hd}+ generates correct thac0`, () => {
        expect(actor?.system.thac0.value).equal(thac0PlusData?.value);
        expect(actor?.system.thac0.bba).equal(19 - thac0PlusData?.value);
      });
    });

    await actor?.delete();
  });

  describe("rollHP(options)", async () => {
    const actor = (await createMockActor("monster")) as OseActor;
    const conScoreSpread = Array.from({ length: 20 }, (_el, idx) => idx + 1);
    const conBonusSpread = [-3, -3, -3, -2, -2, -1, -1, -1, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3];
    const hdSpread = [4, 6, 8, 10, 12, 20];
    conScoreSpread.forEach((con, idx) => {
      hdSpread.forEach((hd) => {
        it(`${hd} hd with ${con} Con correctly rolls HP`, async () => {
          await actor?.update({
            system: { hp: { hd: `1d${hd}` }, scores: { con: { value: con } } },
          });
          await actor?.rollHP();
          assert(actor?.system.hp.max - conBonusSpread[idx] >= 1);
          assert(actor?.system.hp.value - conBonusSpread[idx] >= 1);
          assert(actor?.system.hp.max - conBonusSpread[idx] >= hd);
          assert(actor?.system.hp.value - conBonusSpread[idx] >= hd);
        });
      });
    });
    await actor?.delete();
  });

  describe("rollSave(save, options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    const saves = ["death", "wand", "paralysis", "breath", "spell"];
    saves.forEach((save) => {
      it(`is functional for ${save} saves on character`, async () => {
        const actor = (await createMockActor("character")) as OseActor;
        expect(game.messages?.size).equal(0);
        await actor?.rollSave(save, { fastForward: true });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        await actor?.delete();
      });

      it(`is functional for ${save} saves on monster`, async () => {
        const actor = (await createMockActor("monster")) as OseActor;
        expect(game.messages?.size).equal(0);
        await actor.rollSave(save, { fastForward: true });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        await actor?.delete();
      });
    });
  });

  describe("rollMorale(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollMorale();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollMorale();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });
  });

  describe("rollLoyalty(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollLoyalty();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollLoyalty();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });
  });

  describe("rollReaction(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollReaction({ fastForward: true });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollReaction({ fastForward: true });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });
  });

  describe("rollCheck(score, options)", () => {
    const scores = ["str", "int", "dex", "wis", "con", "cha"];

    afterEach(async () => {
      await trashChat();
    });

    scores.forEach((score) => {
      it(`${score} for character`, async () => {
        const actor = (await createMockActor("character")) as OseActor;
        expect(game.messages?.size).equal(0);
        await actor.rollCheck(score, { fastForward: true });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        await actor.delete();
      });

      it(`${score} for character`, async () => {
        const actor = (await createMockActor("monster")) as OseActor;
        expect(game.messages?.size).equal(0);
        await actor.rollCheck(score, { fastForward: true });
        await waitForInput();
        expect(game.messages?.size).equal(0);
        await actor.delete();
      });
    });

    it("applies an explicit bonus to the target without changing the score", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      const target = actor.system.scores.wis.value;
      await actor.rollCheck("wis", { fastForward: true, bonus: 1 });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.contents[0]?.content).contain(`(${target + 1} or lower)`);
      expect(actor.system.scores.wis.value).equal(target);
      await actor.delete();
    });
  });

  describe("rollHitDice(options)", () => {
    const conScoreSpread = Array.from({ length: 20 }, (_el, idx) => idx + 1);
    const conBonusSpread = [-3, -3, -3, -2, -2, -1, -1, -1, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3];
    const levelSpread = Array.from({ length: 9 }, (_el, idx) => idx + 1);

    conScoreSpread.forEach((con, idx) => {
      const conMod = conBonusSpread[idx] || 0;
      const expectedTerms = 3;
      const modSign = conMod < 0 ? "-" : "+";
      const modUnsigned = modSign === "-" ? conMod * -1 : conMod;
      levelSpread.forEach((level) => {
        it(`constructs the roll terms correctly with level ${level} and con ${con}`, async () => {
          const actor = (await createMockActor("character")) as OseActor;
          await actor?.update({
            system: {
              details: { level },
              hp: { hd: `${level}d8` },
              scores: { con: { value: con } },
            },
          });
          const roll = await actor.rollHitDice();

          expect(roll.terms.length).equal(1); // FunctionTerm: max(1d8 + 0, 1)
          expect(roll.terms[0].rolls.length).equal(2); // 1d8 + 0, 1
          expect(roll.terms[0].rolls[0].terms.length).equal(expectedTerms); // 1d8, +, 0
          expect(roll.terms[0].rolls[0].terms[0].expression).equal(
            actor?.system.hp.hd, // 1d8
          );
          expect(roll.terms[0].rolls[0].terms[1].operator).equal(modSign);
          expect(roll.terms[0].rolls[0].terms[2].expression).equal((modUnsigned * level).toString());
          expect(actor?.system.scores.con.mod).equal(conMod);
          await actor?.delete();
        });
      });
    });

    after(async () => {
      await trashChat();
    });
  });

  describe("rollAppearing(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollAppearing();
      await waitForInput();
      expect(game.messages?.size).equal(0);
      await actor.delete();
    });

    describe("for monster", () => {
      it("in wilderness", async () => {
        const actor = (await createMockActor("monster")) as OseActor;
        expect(game.messages?.size).equal(0);
        await actor.rollAppearing({ check: "wilderness" });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        expect(game.messages?.contents[0].content).contain(
          game.i18n.format("OSE.roll.appearing", { type: game.i18n.localize("OSE.roll.appearingWilderness") }),
        );
        await actor.delete();
      });

      it("in other", async () => {
        const actor = (await createMockActor("monster")) as OseActor;
        expect(game.messages?.size).equal(0);
        await actor.rollAppearing({ check: "other" });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        expect(game.messages?.contents[0].content).contain(
          game.i18n.format("OSE.roll.appearing", { type: game.i18n.localize("OSE.roll.appearingDungeon") }),
        );
        await actor.delete();
      });
    });
  });

  describe("rollExploration(expl, options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    const explorationOptions: ExplorationSkill[] = ["ld", "od", "sd", "ft", "fg", "hn"];
    explorationOptions.forEach((expl) => {
      it("for character", async () => {
        const actor = (await createMockActor("character")) as OseActor;
        expect(game.messages?.size).equal(0);
        await actor.rollExploration(expl, { fastForward: true });
        await waitUntil(() => (game.messages?.size ?? 0) >= 1);
        expect(game.messages?.contents[0].content).contain(
          game.i18n.format("OSE.roll.exploration", {
            exploration: game.i18n.localize(`OSE.exploration.${expl}.long`),
          }),
        );
        await actor.delete();
      });
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollExploration("ld", { fastForward: true });
      await waitForInput();
      expect(game.messages?.size).equal(0);
      await actor.delete();
    });
  });

  describe("exploration skills from abilities", () => {
    const listening = (rollTarget: number) => ({
      name: "Listening at Doors",
      type: "ability",
      system: { roll: "1d6", rollType: "below", rollTarget, exploration: "ld" },
    });

    it("raises the skill to the ability's target and follows edits", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      const [ability] = await actor.createEmbeddedDocuments("Item", [listening(2)]);
      expect(actor.system.exploration.ld).equal(2);
      expect(actor.system.explorationFrom.ld).equal("Listening at Doors");
      await ability.update({ "system.rollTarget": 3 });
      expect(actor.system.exploration.ld).equal(3);
      expect(actor._source.system.exploration.ld).equal(1);
      await actor.delete();
    });

    it("applies Active Effects on top of the raised value", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.createEmbeddedDocuments("Item", [listening(2)]);
      await actor.createEmbeddedDocuments("ActiveEffect", [
        { name: "Keen Ears", changes: [{ key: "system.exploration.ld", mode: 2, value: "1" }] },
      ]);
      expect(actor.system.exploration.ld).equal(3);
      await actor.delete();
    });

    it("rolls every flagged ability against the character's skill", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.createEmbeddedDocuments("Item", [listening(2), { ...listening(1), name: "Keen Hearing" }]);
      const keenHearing = actor.items.getName("Keen Hearing") as OseItem;
      expect(keenHearing.system.effectiveTarget).equal(2);
      await keenHearing.rollFormula();
      await waitUntil(() => (game.messages?.size ?? 0) >= 1);
      expect(game.messages?.contents.at(-1)?.content).contain(
        game.i18n.format("OSE.roll.direction.orLower", { target: 2 }),
      );
      await trashChat();
      await actor.delete();
    });
  });

  describe("class tables on the character", () => {
    const thief = (level: number) => ({
      name: "Thief",
      type: "class",
      system: {
        key: "thief",
        level,
        tables: [
          {
            key: "skills",
            label: "Thief Skills",
            columns: [
              { key: "hs", name: "Hide in shadows" },
              { key: "hn", name: "Hear noise" },
            ],
            rows: [
              { hs: 10, hn: "1-2" },
              { hs: 15, hn: "1-2" },
              { hs: 20, hn: "1-3" },
            ],
          },
        ],
      },
    });
    const hide = {
      name: "Hide in Shadows",
      type: "ability",
      system: { roll: "1d100", rollType: "below", targetFrom: "skills.hs" },
    };

    afterEach(async () => {
      await trashChat();
    });

    it("lists each column's current value and levels, separate from Listen at Door", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(actor.system.tables).deep.equal({});
      await actor.createEmbeddedDocuments("Item", [thief(3)]);
      expect(actor.system.tables.skills.hs).deep.equal({ current: 20, levels: [10, 15, 20] });
      expect(actor.system.tables.skills.hn.current).equal(3);
      expect(actor.system.exploration.ld).equal(1);
      await actor.delete();
    });

    it("applies Active Effects to a column, and linked abilities roll the final value", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.createEmbeddedDocuments("Item", [thief(3), hide]);
      const ability = actor.items.getName("Hide in Shadows") as OseItem;
      await actor.createEmbeddedDocuments("ActiveEffect", [
        { name: "Cloak of Elvenkind", changes: [{ key: "system.tables.skills.hs.current", mode: 2, value: "10" }] },
      ]);
      expect(actor.system.tables.skills.hs.current).equal(30);
      expect(ability.system.effectiveTarget).equal(30);
      expect(actor.system.tableSources("skills.hs")).equal("Thief 20, Cloak of Elvenkind +10");
      await ability.rollFormula();
      await waitUntil(() => (game.messages?.size ?? 0) >= 1);
      expect(game.messages?.contents.at(-1)?.content).contain(
        game.i18n.format("OSE.roll.direction.orLower", { target: 30 }),
      );
      await actor.delete();
    });
  });

  describe("rollDamage(attData, options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollDamage({ label: "test" });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(`test - ${game.i18n.localize("OSE.Damage")}`);
      await actor.delete();
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollDamage({ label: "test" });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(`test - ${game.i18n.localize("OSE.Damage")}`);
      await actor.delete();
    });

    it("Adds roll.dmg to damage parts if provided", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.messages?.size).equal(0);
      await actor.rollDamage({
        label: "test",
        roll: { dmg: "15" },
      });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(`test - ${game.i18n.localize("OSE.Damage")}`);
      expect(game.messages?.contents[0].content).contain("15");
      await actor.delete();
    });

    it("Adds strength bonus if melee damage roll", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor?.update({ system: { scores: { str: { value: 1 } } } });
      expect(actor.system.scores.str.value).equal(1);
      expect(game.messages?.size).equal(0);
      await actor.rollDamage({
        label: "test",
        roll: { dmg: "15", type: "melee" },
      });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(`test - ${game.i18n.localize("OSE.Damage")}`);
      expect(game.messages?.contents[0].content).contain("15 - 3");
      await actor.delete();
    });
  });

  describe("targetAttack(data, type, options)", function () {
    // Token draw, targeting and per-test canvas cleanup are all asynchronous
    // canvas operations; allow generous headroom over mocha's 2000ms default.
    this.timeout(30_000);
    // Release any targets and remove any tokens left on the active scene so each
    // test starts from a known-clean state (prevents cross-test target/message
    // leakage that made this suite flaky).
    const clearTargetsAndTokens = async () => {
      game.user?.targets.forEach((t) => {
        t.setTarget(false, { releaseOthers: false, groupSelection: true });
      });
      await waitUntil(() => (game.user?.targets.size ?? 0) === 0);
      const tokenIds = (canvas.scene?.tokens?.contents ?? []).map((t) => t.id);
      if (tokenIds.length > 0) {
        await canvas.scene?.deleteEmbeddedDocuments("Token", tokenIds);
      }
      await waitForInput();
    };

    before(async function () {
      // Activating a scene tears down and redraws the whole canvas, which can
      // take well over mocha's 2000ms default headless.
      this.timeout(30_000);
      const scene = await createMockScene();
      await scene?.activate();
      // Wait until the canvas has actually finished drawing the new scene —
      // creating tokens before that throws "Cannot read properties of null
      // (reading 'addChild')" from the tokens layer.
      await waitUntil(() => canvas.ready && canvas.scene?.id === scene?.id && Boolean(canvas.tokens));
      await waitForInput();
    });

    afterEach(async () => {
      await clearTargetsAndTokens();
      await trashChat();
      await waitForInput();
    });

    it("One target causes one attack roll", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      const token = await actor.getTokenDocument();
      await token.constructor.create(token, { parent: canvas.scene });
      // Wait until the token's placeable has been FULLY drawn: targeting a
      // token before Token#_draw assigns `targetArrows` crashes the canvas
      // ticker ("Cannot read properties of undefined (reading 'clear')" in
      // Token._drawTargetArrows).
      await waitUntil(
        () => canvas.tokens?.placeables.length === 1 && canvas.tokens.placeables.every((t) => Boolean(t.targetArrows)),
      );
      expect(game.user?.targets.size).equal(0);
      for (const t of canvas.tokens?.placeables ?? []) {
        t.setTarget(true, { releaseOthers: false, groupSelection: true });
      }
      expect(canvas.tokens?.placeables[0].actor).not.null;
      expect(canvas.tokens?.placeables[0].actor?.system.ac.value).not.null;
      expect(game.user?.targets.size).equal(1);
      expect(game.messages?.size).equal(0);
      await actor.targetAttack({ roll: { target: {} } }, "melee", {
        skipDialog: true,
      });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      // Release targets and remove the token BEFORE deleting the actor:
      // deleting an actor while its token is still targeted triggers async
      // canvas teardown errors that mocha attributes to this test.
      await clearTargetsAndTokens();
      await actor.delete();
    });

    it("Multiple target causes multiple attack rolls", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      const token = await actor.getTokenDocument();
      await token.constructor.create(token, { parent: canvas.scene });
      const token2 = await actor.getTokenDocument();
      await token2.constructor.create(token2, { parent: canvas.scene });
      // Wait until both placeables have been FULLY drawn (see above: targeting
      // before `targetArrows` exists crashes the canvas ticker).
      await waitUntil(
        () => canvas.tokens?.placeables.length === 2 && canvas.tokens.placeables.every((t) => Boolean(t.targetArrows)),
      );
      expect(game.user?.targets.size).equal(0);
      for (const t of canvas.tokens?.placeables ?? []) {
        t.setTarget(true, { releaseOthers: false, groupSelection: true });
      }
      expect(game.user?.targets.size).equal(2);
      expect(game.messages?.size).equal(0);
      await actor.targetAttack({ roll: { target: {} } }, "melee", {
        skipDialog: true,
      });
      await waitUntil(() => game.messages?.size === 2);
      expect(game.messages?.size).equal(2);
      // Untarget and remove tokens before deleting the actor (see above).
      await clearTargetsAndTokens();
      await actor.delete();
    });

    it("If no target is given, just roll attack", async () => {
      const data = {
        roll: {
          blindroll: false,
          dmg: ["1d6"],
          thac0: 15,
          target: {
            actor: { system: { ac: { value: 0 }, aac: { value: 9 } } },
          },
        },
      };
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.user?.targets.size).equal(0);
      expect(game.messages?.size).equal(0);
      await actor.targetAttack(data, "melee", { skipDialog: true });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    after(async () => {
      await clearTargetsAndTokens();
      await cleanUpScenes();
    });
  });

  describe("rollAttack(attdata, options)", () => {
    before(async () => {
      await trashChat();
    });

    afterEach(async () => {
      await trashChat();
      await waitForInput();
    });

    it("rolls a d20 if supplied no data", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {} }, { skipDialog: true });
      expect(rolldata.formula).equal("1d20");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    it("Provided an item, adds item damage to dmgParts", async () => {
      const actor = await createMockActor("character");
      const item = await createWorldTestItem("weapon");
      expect(item?.system.damage).is.not.undefined;
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {}, item }, { skipDialog: true });
      expect(rolldata.formula).equal("1d20");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(
        game.i18n.format("OSE.roll.attacksWith", { name: item?.name }),
      );
      expect(game.messages?.contents[0].content).contain("1d20");
      actor?.delete();
      item?.delete();
    });

    it("If missile attack, add dex mod to attack roll", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {} }, { type: "missile", skipDialog: true });
      expect(rolldata.formula).equal("1d20 - 3");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    it("If melee attack, add str mod to attack roll", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { scores: { str: { value: 18 } } } });
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {} }, { type: "melee", skipDialog: true });
      expect(rolldata.formula).equal("1d20 + 3");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    // @todo: How to verify if possible to miss, thus obfuscating dmg roll?
    it("If melee attack, add str mod to damage roll", async () => {
      // Ensure the dice roll is a 10 to make sure the attack is successful
      const existingRandomFunction = CONFIG.Dice.randomUniform;
      CONFIG.Dice.randomUniform = () => rollSpecificNumber(10, 20);

      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { scores: { str: { value: 18 } } } });
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {} }, { type: "melee", skipDialog: true });
      expect(rolldata.formula).equal("1d20 + 3");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(game.i18n.localize("OSE.messages.InflictsDamage"));
      expect(game.messages?.contents[0].content).contain("1d6 + 3");
      await actor.delete();

      // Restore the original random function
      CONFIG.Dice.randomUniform = existingRandomFunction;
    });

    for (const [type, formula] of [
      ["melee", "1d6 + 2"],
      ["missile", "1d6 + 2"],
    ]) {
      it(`If ${type} attack, add the ${type} damage bonus to damage roll`, async () => {
        const existingRandomFunction = CONFIG.Dice.randomUniform;
        CONFIG.Dice.randomUniform = () => rollSpecificNumber(10, 20);

        const actor = (await createMockActor("character")) as OseActor;
        await actor.update({
          system: { scores: { str: { value: 10 }, dex: { value: 18 } }, damage: { mod: { [type]: 2 } } },
        });
        await actor.rollAttack({ roll: {} }, { type, skipDialog: true });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.contents[0].content).contain(formula);
        await actor.delete();

        CONFIG.Dice.randomUniform = existingRandomFunction;
      });
    }

    it("If item provided with a bonus, it is added as bonus to attack roll", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      const item = await createWorldTestItem("weapon");
      await item?.update({ system: { bonus: 18 } });
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {}, item }, { skipDialog: true });
      expect(rolldata.formula).equal("1d20 + 18");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });
  });

  describe("applyDamage(amount, multiplier)", () => {
    it("doesn't remove hp if no variables are given", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 10, max: 10 } } });
      expect(actor.system.hp.value).equal(10);
      await actor.applyDamage();
      expect(actor.system.hp.value).equal(10);
      await actor.delete();
    });

    it("calculates the amount with amount", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 10, max: 10 } } });
      expect(actor.system.hp.value).equal(10);
      await actor.applyDamage(3);
      expect(actor.system.hp.value).equal(7);
      await actor.delete();
    });

    it("calculates the amount with amount and multiplier", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 10, max: 10 } } });
      expect(actor.system.hp.value).equal(10);
      await actor.applyDamage(3, 2);
      expect(actor.system.hp.value).equal(4);
      await actor.delete();
    });

    it("calculates the amount with amount and negative multiplier", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 1, max: 10 } } });
      expect(actor.system.hp.value).equal(1);
      await actor.applyDamage(3, -2);
      expect(actor.system.hp.value).equal(7);
      await actor.delete();
    });

    it("calculates the amount with negative amount", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 1, max: 10 } } });
      expect(actor.system.hp.value).equal(1);
      await actor.applyDamage(-3);
      expect(actor.system.hp.value).equal(4);
      await actor.delete();
    });

    it("doesn't reduce lower than 0 hp with only amount", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 10, max: 10 } } });
      expect(actor.system.hp.value).equal(10);
      await actor.applyDamage(20);
      expect(actor.system.hp.value).equal(0);
      await actor.delete();
    });

    it("doesn't reduce lower than 0 hp with amount and multiplier", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 10, max: 10 } } });
      expect(actor.system.hp.value).equal(10);
      await actor.applyDamage(4, 3);
      expect(actor.system.hp.value).equal(0);
      await actor.delete();
    });

    it("doesn't increase higher than max hp with only amount", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 1, max: 10 } } });
      expect(actor.system.hp.value).equal(1);
      await actor.applyDamage(-20);
      expect(actor.system.hp.value).equal(10);
      await actor.delete();
    });

    it("doesn't increase higher than max hp with amount and multiplier", async () => {
      const actor = (await createMockActor("character")) as OseActor;
      await actor.update({ system: { hp: { value: 1, max: 10 } } });
      expect(actor.system.hp.value).equal(1);
      await actor.applyDamage(4, -3);
      expect(actor.system.hp.value).equal(10);
      await actor.delete();
    });

    describe("Hovering at Death's Door (Optional Rule)", () => {
      let setting: boolean;
      let actor: OseActor;
      before(async () => {
        setting = game.settings.get(game.system.id, "deathsDoor") as boolean;
        await game.settings.set(game.system.id, "deathsDoor", true);
      });
      after(async () => {
        await game.settings.set(game.system.id, "deathsDoor", setting);
      });
      beforeEach(async () => {
        actor = (await createMockActor("character")) as OseActor;
        await actor.update({ system: { hp: { value: 10, max: 10 } } });
      });
      afterEach(async () => {
        await actor.delete();
      });

      it("knocks out and bleeds at 0 to -3hp", async () => {
        await actor.applyDamage(12);
        expect(actor.system.hp.value).equal(-2);
        expect(actor.statuses.has("unconscious")).equal(true);
        expect(actor.statuses.has("bleeding")).equal(true);
      });

      it("kills below -3hp", async () => {
        await actor.applyDamage(30);
        expect(actor.system.hp.value).equal(-10);
        expect(actor.statuses.has("dead")).equal(true);
        expect(actor.statuses.has("bleeding")).equal(false);
      });

      it("wakes with 1hp when healed", async () => {
        await actor.applyDamage(12);
        await actor.applyDamage(5, -1);
        expect(actor.system.hp.value).equal(1);
        expect(actor.statuses.has("unconscious")).equal(false);
        expect(actor.statuses.has("bleeding")).equal(false);
      });

      it("still stops monsters at 0hp", async () => {
        const monster = (await createMockActor("monster")) as OseActor;
        await monster.update({ system: { hp: { value: 10, max: 10 } } });
        await monster.applyDamage(12);
        expect(monster.system.hp.value).equal(0);
        await monster.delete();
      });

      it("loses 1hp per round while bleeding, until bound", async () => {
        await actor.applyDamage(12);
        const combat = await Combat.create({});
        await combat.createEmbeddedDocuments("Combatant", [{ actorId: actor.id }]);
        try {
          await combat._onStartRound({ round: 2, turn: 0, skipped: false });
          expect(actor.system.hp.value).equal(-3);
          await actor.toggleStatusEffect("bleeding", { active: false });
          await combat._onStartRound({ round: 3, turn: 0, skipped: false });
          expect(actor.system.hp.value).equal(-3);
        } finally {
          await combat.delete();
        }
      });

      it("rolls 1d6 turns to wake when wounds are bound", async () => {
        await actor.applyDamage(12);
        await trashChat();
        await actor.toggleStatusEffect("bleeding", { active: false });
        await waitUntil(() => game.messages.size > 0);
        expect(game.messages.contents[0].rolls[0].formula).equal("1d6");
        expect(actor.system.hp.value).equal(-2);
      });
    });
  });
};
