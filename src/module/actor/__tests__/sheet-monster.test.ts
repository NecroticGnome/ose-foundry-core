/**
 * @file Contains tests for Monster Sheet.
 */
// eslint-disable-next-line import/no-cycle
import type { QuenchMethods } from "../../../e2e";
import {
  cleanUpActorsByKey,
  closeSheets,
  closeV2Dialogs,
  createActorTestItem,
  createMockActorKey,
  delay,
  getMockActorKey,
  openV2Dialogs,
  waitForInput,
} from "../../../e2e/testUtils";
import type OseActorSheetMonster from "../monster-sheet";

export const key = "ose.actor.sheet.monster";
export const options = { displayName: "OSE: Actor: Sheet: Monster" };

export default ({ describe, it, expect, after, before }: QuenchMethods) => {
  const orginalCtrlSetting = game.settings.get(game.system.id, "invertedCtrlBehavior");

  after(async () => {
    await game.settings.set(game.system.id, "invertedCtrlBehavior", orginalCtrlSetting);
    await cleanUpActorsByKey(key);
    await closeSheets();
  });

  describe("DEFAULT_OPTIONS", () => {
    it("Has correctly set DEFAULT_OPTIONS", async () => {
      const actor = await createMockActorKey("monster", {}, key);
      const sheet = actor?.sheet as unknown as OseActorSheetMonster;

      expect(sheet.options.classes).contain("ose");
      expect(sheet.options.classes).contain("sheet");
      expect(sheet.options.classes).contain("actor");
      expect(sheet.options.classes).contain("monster");

      const Sheet = sheet.constructor as typeof OseActorSheetMonster;
      expect(Sheet.PARTS.sheet.template).contain("/templates/actors/monster-sheet.html");
      expect(sheet.options.position.width).equal(450);
      expect(sheet.options.position.height).equal(573);
      expect(sheet.options.window.resizable).is.true;

      expect(Sheet.TABS.primary.initial).equal("attributes");
      expect(Sheet.TABS.primary.tabs.map((t) => t.id)).deep.equal([
        "attributes",
        "inventory",
        "spells",
        "notes",
        "effects",
      ]);
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  // @todo: Do we need separate tests for this, or is getData() enough?
  describe("_prepareItems(data)", () => {});

  describe("_prepareContext()", () => {
    it("returns the expected data", async () => {
      const actor = await createMockActorKey("monster", {}, key);
      const data = await actor?.sheet?._prepareContext({});

      // _prepareItems tests
      expect(Object.keys(data)).contain("owned");
      expect(Object.keys(data?.owned)).contain("weapons");
      expect(Object.keys(data?.owned)).contain("items");
      expect(Object.keys(data?.owned)).contain("containers");
      expect(Object.keys(data?.owned)).contain("armors");
      expect(Object.keys(data?.owned)).contain("treasures");
      expect(Object.keys(data)).contain("attackPatterns");
      expect(Object.keys(data)).contain("spells");
      expect(Object.keys(data)).contain("isNew");

      expect(data?.config.morale).equal(game.settings.get(game.system.id, "morale"));
      expect(Object.keys(data)).contain("system");
      expect(Object.keys(data?.system)).contain("details");
      expect(Object.keys(data)).contain("treasureLink");
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  describe("movement details", () => {
    it("suggests the encounter rate when blank", async () => {
      const actor = await createMockActorKey(
        "monster",
        { system: { movement: { base: 60 }, details: { movement: "" }, saves: { death: { value: 12 } } } },
        key,
      );
      await actor?.sheet?.render({ force: true });
      const field = actor?.sheet?.element.querySelector<HTMLInputElement>('input[name="system.details.movement"]');
      expect(field?.placeholder).equal("60′ (20′)");
      expect(field?.value).equal("");

      await actor?.sheet?.submit();
      expect(actor?._source.system.details.movement).equal("");
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  describe("generateSave()", () => {
    it("renders a dialog", async () => {
      const actor = await createMockActorKey("monster", {}, key);
      actor?.sheet?.generateSave();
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

  describe("_onDrop(event)", () => {
    const createMockRollTable = async () => CONFIG.RollTable.documentClass.create({ name: "Test RollTable" });

    after(async () => {
      await cleanUpActorsByKey(key);
      for (const rt of game.tables?.filter((rt) => rt.name === "Test RollTable") ?? []) {
        await rt.delete();
      }
    });

    it("Can drag testing RollTable to Monster", async () => {
      const actor = await createMockActorKey(
        "monster",
        { system: { details: { treasure: { type: "+ 100gp" } } } },
        key,
      );
      const rollTable = await createMockRollTable();
      actor?.sheet?.render({ force: true });
      await delay(500); // Wait for sheet to render and the roll table to exist in the DOM

      // Setup DOM elements
      const dragElement = document.querySelector(`#tables li[data-entry-id="${rollTable?.id}"]`);
      const dropElement = document.querySelector(".monster .window-content");

      // Check DOM elements
      expect(dragElement).not.null;
      expect(dropElement).not.null;

      // Perform Drag
      const mockDragStartEvent = new DragEvent("dragstart", {
        dataTransfer: new DataTransfer(),
        bubbles: true,
        cancelable: true,
      });
      dragElement?.dispatchEvent(mockDragStartEvent);

      // Drop it
      // eslint-disable-next-line no-underscore-dangle
      actor?.sheet?._onDrop(mockDragStartEvent);
      await waitForInput();

      // Verify
      expect(actor?.system.details.treasure.table).equal(`@UUID[RollTable.${rollTable?.id}]`);
      expect(actor?.system.details.treasure.type).equal("+ 100gp");
    });

    it("links a table whose drag data is cleared once the drop handler awaits", async () => {
      const actor = await createMockActorKey("monster", {}, key);
      const rollTable = await createMockRollTable();
      let readable = true;
      const json = JSON.stringify({ type: "RollTable", uuid: rollTable?.uuid });
      const event = { dataTransfer: { getData: () => (readable ? json : "") } } as unknown as DragEvent;
      // eslint-disable-next-line no-underscore-dangle
      const dropped = (actor?.sheet as unknown as OseActorSheetMonster)._onDrop(event);
      readable = false;
      await dropped;
      await waitForInput();

      expect(actor?.system.details.treasure.table).equal(`@UUID[RollTable.${rollTable?.id}]`);
    });

    it("shows linked tables alongside typed treasure", async () => {
      const actor = await createMockActorKey(
        "monster",
        { system: { details: { treasure: { type: "C + 100gp" } } } },
        key,
      );
      await actor?.sheet?.render({ force: true });
      await waitForInput();
      const typed = actor?.sheet?.element.querySelector<HTMLInputElement>('input[name="system.details.treasure.type"]');
      expect(typed?.value).equal("C + 100gp");

      const tables = (await RollTable.create([
        { name: `Treasure A ${key}` },
        { name: `Treasure B ${key}` },
      ])) as unknown as RollTable[];
      try {
        const links = tables.map((t) => `@UUID[RollTable.${t.id}]`).join(" ");
        await actor?.update({ "system.details.treasure.table": links });
        await actor?.sheet?.render({ force: true });
        await waitForInput();
        const field = actor?.sheet?.element.querySelector(".treasure-table");
        expect(field?.querySelectorAll(".treasure-links a").length).equal(2);
        // Creation order isn't guaranteed, so compare with the first link.
        expect(field?.querySelector(".treasure-summary a")?.textContent?.trim()).equal(tables[0]?.name);
        expect(field?.querySelector(".treasure-summary .more")?.textContent).equal("+2");
        expect(field?.querySelector<HTMLInputElement>('input[name="system.details.treasure.type"]')?.value).equal(
          "C + 100gp",
        );
      } finally {
        await RollTable.deleteDocuments(tables.map((t) => t.id as string));
      }
    });
  });

  describe("_resetAttacks(event)", () => {
    it("resets the counter to max", async () => {
      const actor = await createMockActorKey("monster", {}, key);
      actor?.sheet?.render({ force: true });
      const [item] = await createActorTestItem(actor, "weapon");
      item.update({
        system: {
          counter: {
            max: 4,
            value: 1,
          },
        },
      });
      await delay(400);

      expect(item.system.counter.value).equal(1);

      // Click on reset
      actor?.sheet?.element.querySelector<HTMLElement>(".item-reset")?.click();
      await waitForInput();

      expect(item.system.counter.value).equal(4);
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  describe("_updateAttackCounter(event)", () => {
    before(() => {
      game.settings.set(game.system.id, "invertedCtrlBehavior", true);
    });

    it("updates counter when rolling", async () => {
      const actor = await createMockActorKey("monster", {}, key);
      actor?.sheet?.render({ force: true });
      const [item] = await createActorTestItem(actor, "weapon");
      item.update({
        system: {
          counter: {
            max: 4,
            value: 4,
          },
        },
      });
      await delay(400);

      expect(item.system.counter.value).equal(4);

      // Click on reset
      actor?.sheet?.element.querySelector<HTMLElement>(`.tab .item[data-item-id="${item.id}"] .item-image`)?.click();
      await waitForInput();

      expect(item.system.counter.value).equal(3);
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });

  describe("_cycleAttackPatterns(event)", () => {
    const colors = Object.keys(CONFIG.OSE.colors);
    colors.push("transparent");

    before(async () => {
      const actor = await createMockActorKey("monster", {}, key);
      actor?.sheet?.render({ force: true });
      await createActorTestItem(actor, "weapon");
      await delay(300);
    });

    describe("properly cycles between colors", () => {
      colors.forEach((color) => {
        it(`works for color ${color}`, async () => {
          const actor = await getMockActorKey(key);
          const item = actor?.items.contents[0];
          const currentPattern = item?.system.pattern;

          expect(currentPattern).not.undefined;
          const patternIndex = colors.indexOf(currentPattern);
          const nextIndex = patternIndex + 1 === colors.length ? 0 : patternIndex + 1;

          // Click the thing
          actor?.sheet?.element.querySelector<HTMLElement>(".item-pattern")?.click();
          await delay(200);

          // Verify
          expect(item?.system.pattern).equal(colors[nextIndex]);
        });
      });
    });

    after(async () => {
      await cleanUpActorsByKey(key);
    });
  });
};
