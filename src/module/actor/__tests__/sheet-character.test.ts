/**
 * @file Contains tests for Character Sheet.
 */
// eslint-disable-next-line import/no-cycle
import type { QuenchMethods } from "../../../e2e";
import {
  cleanUpActorsByKey,
  closeSheets,
  closeV2Dialogs,
  createMockActorKey,
  delay,
  openV2AppsByClass,
  openV2Dialogs,
  trashChat,
  waitForInput,
  waitUntil,
} from "../../../e2e/testUtils";
import type OseActorSheetCharacter from "../character-sheet";

export const key = "ose.actor.sheet.character";
export const options = { displayName: "OSE: Actor: Sheet: Character" };

export default ({ describe, it, expect, after, afterEach }: QuenchMethods) => {
  after(async () => {
    await cleanUpActorsByKey(key);
    await closeSheets();
  });

  describe("DEFAULT_OPTIONS", () => {
    it("Has correctly set DEFAULT_OPTIONS", async () => {
      const actor = await createMockActorKey("character", {}, key);
      const sheet = actor?.sheet as unknown as OseActorSheetCharacter;

      expect(sheet.options.classes).contain("ose");
      expect(sheet.options.classes).contain("sheet");
      expect(sheet.options.classes).contain("actor");
      expect(sheet.options.classes).contain("character");

      const Sheet = sheet.constructor as typeof OseActorSheetCharacter;
      expect(Sheet.PARTS.sheet.template).contain("/templates/actors/character-sheet.html");
      expect(sheet.options.position.width).equal(450);
      expect(sheet.options.position.height).equal(558);
      expect(sheet.options.window.resizable).is.true;

      expect(Sheet.TABS.primary.initial).equal("attributes");
      expect(Sheet.TABS.primary.tabs.map((t) => t.id)).deep.equal([
        "attributes",
        "abilities",
        "spells",
        "inventory",
        "notes",
        "effects",
      ]);
    });

    it("hides the spells tab unless spellcasting is enabled", async () => {
      const actor = await createMockActorKey("character", {}, key);
      const sheet = actor?.sheet as unknown as OseActorSheetCharacter;
      expect(Object.keys((await sheet._prepareContext({})).tabs)).not.contain("spells");
      await actor?.update({ system: { spells: { enabled: true } } });
      expect(Object.keys((await sheet._prepareContext({})).tabs)).contain("spells");
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  // @todo: Do we need separate test sfor this, or is getData() enough?
  describe("_prepareItems(data)", () => {});

  // @todo: this is not tested separately as a dialog, should we test it more?
  describe("generateScores()", () => {
    const scores = {
      str: 0,
      int: 0,
      dex: 0,
      wis: 0,
      con: 0,
      cha: 0,
    };

    it("renders the character creator", async () => {
      const actor = await createMockActorKey("character", {}, key);
      const sheet = actor?.sheet as unknown as OseActorSheetCharacter;

      sheet.generateScores();
      await waitForInput();

      const windows = openV2AppsByClass("creator");
      expect(windows.length).equal(1);

      for (const window of windows) {
        await window.close();
      }
    });

    it("clicking on the dices generates scores", async () => {
      const actor = await createMockActorKey("character", {}, key);
      const sheet = actor?.sheet as unknown as OseActorSheetCharacter;

      sheet.generateScores();
      await delay(400);

      const windows = openV2AppsByClass("creator");
      expect(windows.length).equal(1);

      const creator = windows[0].element;
      for (const score of Object.keys(scores)) {
        creator
          .querySelector(`div[data-score="${score}"] a[data-action="rollScore"]`)
          ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      }
      const rolled = (score: string) =>
        Number.parseInt(creator.querySelector(`div[data-score="${score}"] input.score-value`)?.value, 10) > 0;
      await waitUntil(() => Object.keys(scores).every(rolled));
      for (const score of Object.keys(scores)) expect(rolled(score)).equal(true);

      for (const window of windows) {
        await window.close();
      }
    });

    // @todo: this needs fixing
    it("saving scores records data to actor", async () => {
      const actor = await createMockActorKey("character", {}, key);
      const sheet = actor?.sheet as unknown as OseActorSheetCharacter;

      sheet.generateScores();
      await delay(400);

      const windows = openV2AppsByClass("creator");
      expect(windows.length).equal(1);

      const creator = windows[0].element;
      for (const score of Object.keys(scores)) {
        creator
          .querySelector(`div[data-score="${score}"] a[data-action="rollScore"]`)
          ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        await waitForInput();

        const scoreValue = creator.querySelector(`div[data-score="${score}"] input.score-value`);
        const { value } = scoreValue;
        expect(Number.parseInt(value, 10) > 0).equal(true);
        scores[score] = Number.parseInt(value, 10);
      }

      creator.requestSubmit?.();
      await waitForInput();

      expect(actor?.system.scores.str.value).equal(scores.str);
      expect(actor?.system.scores.dex.value).equal(scores.dex);
      expect(actor?.system.scores.wis.value).equal(scores.wis);
      expect(actor?.system.scores.int.value).equal(scores.int);
      expect(actor?.system.scores.con.value).equal(scores.con);
      expect(actor?.system.scores.cha.value).equal(scores.cha);
    });

    // @todo: Auto-roll testing
    // @todo: Gold rolling testing

    afterEach(async () => {
      // Don't delete actors or close windows in bulk, as it interferes with the
      // tests still running.
      await trashChat();
      for (const window of openV2AppsByClass("creator")) await window.close();
      await delay(300);
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  describe("_prepareContext()", () => {
    it("returns the expected data", async () => {
      const actor = await createMockActorKey("character", {}, key);
      const data = await actor?.sheet?._prepareContext({});

      expect(Object.keys(data)).contain("enrichedBiography");
      expect(Object.keys(data)).contain("enrichedNotes");

      // _prepareItems tests
      expect(Object.keys(data)).contain("owned");
      expect(Object.keys(data?.owned)).contain("weapons");
      expect(Object.keys(data?.owned)).contain("items");
      expect(Object.keys(data?.owned)).contain("containers");
      expect(Object.keys(data?.owned)).contain("armors");
      expect(Object.keys(data?.owned)).contain("treasures");
      expect(Object.keys(data)).contain("containers");
      expect(Object.keys(data)).contain("abilities");
      expect(Object.keys(data)).contain("spells");
      expect(Object.keys(data)).contain("slots");
      expect(Object.keys(data)).contain("system");
      expect(data?.system.usesAscendingAC).not.undefined;
      expect(data?.system.meleeMod).not.undefined;
      expect(data?.system.rangedMod).not.undefined;
      expect(data?.system.init).not.undefined;
    });

    it("lets the level 0 spell maximum be set with class items", async () => {
      const actor = await createMockActorKey("character", {}, key);
      const row = { xp: 0, hd: "1d4", hdcon: true, thac0: 19, bba: 0, saves: {}, spellSlots: { 1: 1 } };
      const caster = (name: string, sort: number) => ({
        name,
        type: "class",
        sort,
        system: { key: name, level: 1, levels: [row] },
      });
      await actor?.createEmbeddedDocuments("Item", [
        caster("Magic-User", 1),
        caster("Illusionist", 2),
        { name: "Spark", type: "spell", system: { lvl: 0, class: "Magic-User" } },
      ]);
      for (const pooled of [true, false]) {
        await actor?.sheet?.render({ force: true });
        await waitForInput();
        const selector = `${pooled ? ".spell-pool " : ""}input[name="system.spells.0.max"]`;
        expect(actor?.sheet?.element.querySelector(selector), pooled ? "pools" : "single class").not.null;
        await actor?.items.getName("Illusionist")?.delete();
      }
      await actor?.sheet?.close();
    });

    it("uses the class level titles until a title is set, without storing them", async () => {
      const actor = await createMockActorKey("character", {}, key);
      const cls = (name: string, titles: string[], sort: number) => ({
        name,
        type: "class",
        sort,
        system: { titles, level: 2 },
      });
      await actor?.createEmbeddedDocuments("Item", [
        cls("Fighter", ["Veteran", "Warrior"], 1),
        cls("Magic-User", ["Medium", "Seer"], 2),
      ]);
      expect(actor?.system.details.title).equal("Warrior / Seer");

      await actor?.sheet?.render(true);
      await waitUntil(() => actor?.sheet?.element?.querySelector('[name="system.details.alignment"]'));
      await actor?.sheet?.submit();
      expect(actor?._source.system.details.title).equal("");

      await actor?.update({ "system.details.title": "Lord" });
      expect(actor?.system.details.title).equal("Lord");
      await actor?.sheet?.close();
    });

    it("shows exploration skills raised by abilities without storing them", async () => {
      const actor = await createMockActorKey("character", {}, key);
      await actor?.createEmbeddedDocuments("Item", [
        {
          name: "Keen Hearing",
          type: "ability",
          system: { roll: "1d6", rollType: "below", rollTarget: 3, exploration: "ld" },
        },
      ]);
      await actor?.sheet?.render(true);
      await waitUntil(() => actor?.sheet?.element?.querySelector('[name="system.exploration.ld"]'));
      const input = actor?.sheet?.element?.querySelector('[name="system.exploration.ld"]') as HTMLInputElement;
      expect(input.value).equal("3");
      expect(input.dataset.tooltip).contain("Keen Hearing");
      await actor?.sheet?.submit();
      expect(actor?._source.system.exploration.ld).equal(1);
      await actor?.sheet?.close();
    });

    it("shows a class table column's final value and where it comes from", async () => {
      const actor = await createMockActorKey("character", {}, key);
      await actor?.createEmbeddedDocuments("Item", [
        {
          name: "Thief",
          type: "class",
          system: {
            key: "thief",
            level: 1,
            tables: [
              { key: "skills", label: "Skills", columns: [{ key: "hn", name: "Hear noise" }], rows: [{ hn: "1-2" }] },
            ],
          },
        },
      ]);
      await actor?.createEmbeddedDocuments("ActiveEffect", [
        { name: "Keen Ears", changes: [{ key: "system.tables.skills.hn.current", mode: 2, value: "1" }] },
      ]);
      await actor?.sheet?.render(true);
      await waitUntil(() => actor?.sheet?.element?.querySelector(".class-table-cell"));
      const cell = actor?.sheet?.element?.querySelector(".class-table-cell") as HTMLElement;
      expect(cell.querySelector(".cell-value")?.textContent).equal("1-3");
      expect(cell.dataset.tooltip).equal("Hear noise: Thief 2, Keen Ears +1");
      await actor?.sheet?.close();
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  describe("layout", () => {
    it("keeps the tab body inside the window when warnings are shown", async () => {
      const actor = await createMockActorKey("character", { system: { scores: { con: { value: 8 } } } }, key);
      await actor.createEmbeddedDocuments("Item", [
        { name: "Hardy", type: "class", system: { key: "hardy", requirements: "Minimum CON 9", level: 1 } },
      ]);
      expect(actor.system.warnings.length).greaterThan(0);
      const sheet = actor.sheet as unknown as OseActorSheetCharacter & { _showWarnings: boolean };
      sheet._showWarnings = true;
      await sheet.render(true);
      await waitUntil(() => !!sheet.element?.querySelector(".sheet-body"));
      const body = (sheet.element.querySelector(".sheet-body") as HTMLElement).getBoundingClientRect();
      const content = (sheet.element.querySelector(".window-content") as HTMLElement).getBoundingClientRect();
      expect(body.bottom).at.most(content.bottom + 1);
      await sheet.close();
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  describe("_onRollAbilityScore(event, target)", () => {
    const loyaltyLink = (sheet: unknown) =>
      (sheet as OseActorSheetCharacter | null | undefined)?.element?.querySelector<HTMLAnchorElement>(
        '.ability-score[data-stat="lr"] a[data-action="rollAbilityScore"]',
      );

    it("rolls the retainer's loyalty when the loyalty score is clicked", async () => {
      const actor = await createMockActorKey("character", { system: { retainer: { enabled: true, loyalty: 7 } } }, key);
      await actor.sheet?.render(true);
      await waitUntil(() => !!loyaltyLink(actor.sheet));
      expect(loyaltyLink(actor.sheet), "loyalty score on the rendered sheet").not.null;
      // Record the call, then roll as normal.
      const roller = actor as unknown as { rollLoyalty: (...args: unknown[]) => unknown };
      const rollLoyalty = roller.rollLoyalty.bind(actor);
      const calls: unknown[][] = [];
      roller.rollLoyalty = (...args) => {
        calls.push(args);
        return rollLoyalty(...args);
      };

      await trashChat();
      loyaltyLink(actor.sheet)?.click();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(calls).to.have.length(1);
      expect(calls[0], "rollLoyalty takes only its options").to.have.length(1);
      expect(calls[0]?.[0]).to.have.property("event").that.is.instanceOf(Event);

      const content = game.messages?.contents[0]?.content ?? "";
      expect(content).contain(game.i18n.localize("OSE.roll.loyalty"));
      expect(content).contain(game.i18n.format("OSE.roll.direction.orLower", { target: "7" }));
      expect(content).contain("roll-result");
      await actor.delete();
    });

    afterEach(async () => {
      await trashChat();
      await closeSheets();
    });
  });

  describe("_chooseLang()", () => {
    it("renders a dialog", async () => {
      const actor = await createMockActorKey("character", {}, key);
      // eslint-disable-next-line no-underscore-dangle
      actor?.sheet?._chooseLang();
      await waitForInput();

      const dialogs = openV2Dialogs();
      expect(dialogs.length).equal(1);
      dialogs[0].close();
    });

    after(async () => {
      await cleanUpActorsByKey(key);
      await closeV2Dialogs();
      await delay(300);
    });
  });

  describe("_pushLang(table)", () => {
    const table = "languages";

    it("renders a dialog", async () => {
      const actor = await createMockActorKey("character", {}, key);
      // eslint-disable-next-line no-underscore-dangle
      actor?.sheet?._pushLang(table);
      await waitForInput();

      const dialogs = openV2Dialogs();
      expect(dialogs.length).equal(1);
      dialogs[0].close();
    });

    it("adds language on OK", async function () {
      this.timeout(10_000);
      const actor = await createMockActorKey("character", {}, key);
      await closeV2Dialogs();
      await waitUntil(() => openV2Dialogs().length === 0);
      // eslint-disable-next-line no-underscore-dangle
      actor?.sheet?._pushLang(table);
      await waitUntil(() => openV2Dialogs().length === 1);

      openV2Dialogs()[0]?.element.querySelector<HTMLButtonElement>('button[data-action="ok"]')?.click();
      await waitUntil(() => openV2Dialogs().length === 0 && actor?.system.languages.value.length === 1);

      const dialogs = openV2Dialogs();
      expect(dialogs.length).equal(0);

      expect(actor?.system.languages.value.length).equal(1);
      expect(actor?.system.languages.value[0]).equal("Common");
    });

    after(async () => {
      await cleanUpActorsByKey(key);
      await closeV2Dialogs();
    });
  });

  describe("_popLang(table, lang)", () => {
    const table = "languages";

    it("can remove added language", async () => {
      const actor = await createMockActorKey("character", {}, key);
      await actor?.update({ "system.languages.value": ["Common"] });
      await waitForInput();

      expect(actor?.system.languages.value.length).equal(1);
      expect(actor?.system.languages.value[0]).equal("Common");

      // eslint-disable-next-line no-underscore-dangle
      actor?.sheet?._popLang(table, "Common");
      await waitForInput();

      expect(actor?.system.languages.value.length).equal(0);
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  describe("_onShowModifiers(event)", () => {
    it("renders a dialog", async () => {
      const actor = await createMockActorKey("character", {}, key);
      await actor?.update({
        system: {
          scores: {
            str: { value: 10 },
            dex: { value: 10 },
            int: { value: 10 },
            con: { value: 10 },
            wis: { value: 10 },
            cha: { value: 10 },
          },
        },
      });
      actor?.sheet?.render({ force: true });
      await waitForInput();

      actor?.sheet?.element.querySelector<HTMLElement>(`.profile a[data-action="modifiers"]`)?.click();
      await delay(200);

      const dialogs = openV2AppsByClass("modifiers");
      expect(dialogs.length).equal(1);
    });

    after(async () => {
      await cleanUpActorsByKey(key);
      await closeV2Dialogs();
      await delay(400);
    });
  });

  describe("_onShowGpCost(event, preparedData)", () => {
    it("renders a dialog", async () => {
      const actor = await createMockActorKey("character", {}, key);
      await actor?.update({
        system: {
          scores: {
            str: { value: 10 },
            dex: { value: 10 },
            int: { value: 10 },
            con: { value: 10 },
            wis: { value: 10 },
            cha: { value: 10 },
          },
        },
      });
      actor?.sheet?.render({ force: true });
      await waitForInput();

      actor?.sheet?.element.querySelector<HTMLElement>(`.profile a[data-action="gpCost"]`)?.click();
      await delay(200);

      const dialogs = openV2AppsByClass("gp-cost");
      expect(dialogs.length).equal(1);
    });

    after(async () => {
      await cleanUpActorsByKey(key);
      await closeV2Dialogs();
      await delay(400);
    });
  });

  // @todo: This seems unfinished
  describe("_onShowItemTooltip(event)", () => {});
};
