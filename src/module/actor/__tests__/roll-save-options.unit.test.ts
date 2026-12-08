import { beforeEach, describe, expect, it, vi } from "vitest";

type SaveResult = { target: number; total: number; isSuccess: boolean };

const globals = globalThis as unknown as Record<string, unknown>;

let forcedDie = 10;
const captures: Array<Record<string, unknown>> = [];
const formulas: string[] = [];

class ForcedRoll {
  formula: string;
  total = 0;
  dice: Array<{ results: Array<{ result: number }> }> = [];

  constructor(formula = "") {
    this.formula = formula;
    formulas.push(formula);
  }

  async evaluate() {
    const [, ...modifiers] = this.formula.split("+").map((part) => part.trim());
    this.dice = [{ results: [{ result: forcedDie }] }];
    this.total = modifiers.reduce((sum, modifier) => sum + (Number(modifier) || 0), forcedDie);
    return this;
  }

  async render() {
    return "<roll></roll>";
  }
}

globals.Actor = class {};
globals.Item = class {};
globals.Roll = ForcedRoll;
globals.ChatMessage = {
  getSpeaker: () => ({}),
  create: (_data: Record<string, unknown>) => {},
};

const config = globals.CONFIG as Record<string, unknown>;
config.Dice = { rollModes: {} };
config.sounds = { dice: "dice" };

const foundryGlobal = globals.foundry as Record<string, unknown>;

type DialogButton = {
  action: string;
  callback?: (event: unknown, button: unknown) => unknown;
};

type DialogOptions = {
  buttons: DialogButton[];
  submit: () => void;
};

class FakeDialog {
  static open: FakeDialog[] = [];
  options: DialogOptions;

  constructor(options: DialogOptions) {
    this.options = options;
    FakeDialog.open.push(this);
  }

  render() {
    return this;
  }

  actions() {
    return this.options.buttons.map((button) => button.action);
  }

  async press(action: string) {
    const button = this.options.buttons.find((entry) => entry.action === action);
    if (!button?.callback) throw new Error(`No ${action} button in the save dialog`);
    await button.callback({}, { form: { bonus: { value: "" }, rollMode: { value: "publicroll" } } });
    this.options.submit();
  }
}

foundryGlobal.applications = {
  api: { DialogV2: FakeDialog },
  handlebars: {
    renderTemplate: vi.fn(async (_template: string, templateData: Record<string, unknown>) => {
      captures.push(templateData);
      return "<div></div>";
    }),
  },
};

const gameGlobal = globals.game as Record<string, unknown>;
gameGlobal.user = { id: "u1" };
gameGlobal.release = { generation: 13 };
gameGlobal.settings = {
  get: (_scope: string, key: string) => (key === "invertedCtrlBehavior" ? false : "publicroll"),
};
gameGlobal.i18n = {
  localize: (key: string) =>
    key === "OSE.saves.magic.short" ? "vs Magic" : key === "OSE.saves.poison.short" ? "vs Poison" : key,
  format: (key: string, data: Record<string, string>) => (key === "OSE.roll.save" ? `Save ${data.save}` : key),
};

const { default: OseActor } = await import("../entity");

const baseSave = 12;
const baseTitle = "Save OSE.saves.death.long";
const makeActor = () => ({
  type: "character",
  system: {
    saves: { death: { value: baseSave } },
    scores: { wis: { mod: 2 } },
    details: { magic: { bonus: 1 } },
  },
});

const rollSave = async (actor: object, options: Record<string, unknown>) =>
  OseActor.prototype.rollSave.call(actor, "death", { fastForward: true, ...options });

const result = () => captures.at(-1)?.result as SaveResult;
const title = () => captures.at(-1)?.title as string;

describe("rollSave programmatic options", () => {
  beforeEach(() => {
    captures.length = 0;
    forcedDie = 10;
  });

  it("lowers the target by a positive bonus and keeps the stored save unchanged", async () => {
    const actor = makeActor();
    await rollSave(actor, { bonus: 2 });
    expect(result().target).toBe(baseSave - 2);
    expect(result().total).toBe(10);
    expect(result().isSuccess).toBe(true);
    expect(actor.system.saves.death.value).toBe(baseSave);
  });

  it("adds the magic modifier to the roll and title", async () => {
    const actor = makeActor();
    await rollSave(actor, { magic: true });
    expect(result().total).toBe(10 + 2 + 1);
    expect(title()).toBe(`${baseTitle} vs Magic (3)`);
    expect(actor.system.saves.death.value).toBe(baseSave);
  });

  it("adds the poison modifier to the roll and title", async () => {
    const actor = makeActor();
    await rollSave(actor, { poison: true });
    expect(result().total).toBe(10 + 1);
    expect(title()).toBe(`${baseTitle} vs Poison (1)`);
    expect(actor.system.saves.death.value).toBe(baseSave);
  });

  it("adds both modifiers in the same order as the dialog", async () => {
    const actor = makeActor();
    await rollSave(actor, { magic: true, poison: true });
    expect(result().total).toBe(10 + 3 + 1);
    expect(title()).toBe(`${baseTitle} vs Magic (3) vs Poison (1)`);
    expect(actor.system.saves.death.value).toBe(baseSave);
  });

  it("keeps the plain roll when no options are supplied", async () => {
    const actor = makeActor();
    await rollSave(actor, {});
    expect(result().target).toBe(baseSave);
    expect(result().total).toBe(10);
    expect(result().isSuccess).toBe(false);
    expect(title()).toBe(baseTitle);
    expect(actor.system.saves.death.value).toBe(baseSave);
  });
});

describe("rollSave dialog selection with magic and poison", () => {
  const currentDialog = () => {
    const dialog = FakeDialog.open.at(-1);
    if (!dialog) throw new Error("rollSave did not open a dialog");
    return dialog;
  };

  // Waits for the async template render that precedes the dialog construction.
  const rollSaveThroughDialog = async (actor: object, options: Record<string, unknown>, action = "ok") => {
    const known = FakeDialog.open.length;
    const pending = OseActor.prototype.rollSave.call(actor, "death", options);
    for (let tick = 0; tick < 20 && FakeDialog.open.length === known; tick++) {
      await Promise.resolve();
    }
    await currentDialog().press(action);
    return pending;
  };

  beforeEach(() => {
    captures.length = 0;
    formulas.length = 0;
    FakeDialog.open.length = 0;
    forcedDie = 10;
  });

  it("still offers the magic and poison buttons when neither is in the roll value", async () => {
    const actor = makeActor();
    await rollSaveThroughDialog(actor, {});
    expect(currentDialog().actions()).toEqual(["ok", "magic", "Poison", "cancel"]);
    expect(formulas.at(-1)).toBe("1d20");
  });

  it("opens the plain roll dialog when magic is already applied, so the modifier is not doubled", async () => {
    const actor = makeActor();
    await rollSaveThroughDialog(actor, { magic: true });
    expect(currentDialog().actions()).toEqual(["ok", "cancel"]);
    expect(formulas.at(-1)).toBe("1d20+3");
    expect(result().total).toBe(10 + 3);
    expect(title()).toBe(`${baseTitle} vs Magic (3)`);
  });

  it("opens the plain roll dialog when poison is already applied, so the modifier is not doubled", async () => {
    const actor = makeActor();
    await rollSaveThroughDialog(actor, { poison: true });
    expect(currentDialog().actions()).toEqual(["ok", "cancel"]);
    expect(formulas.at(-1)).toBe("1d20+1");
    expect(result().total).toBe(10 + 1);
    expect(title()).toBe(`${baseTitle} vs Poison (1)`);
  });

  it("opens the plain roll dialog when both modifiers are already applied", async () => {
    const actor = makeActor();
    await rollSaveThroughDialog(actor, { magic: true, poison: true });
    expect(currentDialog().actions()).toEqual(["ok", "cancel"]);
    expect(formulas.at(-1)).toBe("1d20+3+1");
    expect(result().total).toBe(10 + 3 + 1);
    expect(title()).toBe(`${baseTitle} vs Magic (3) vs Poison (1)`);
  });
});
