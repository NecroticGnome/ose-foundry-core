/**
 * @file Utilities for our Quench tests
 */
import type OseActor from "../module/actor/entity";

const inputDelay = 120;

export const delay = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * If there are messages, purge them.
 */
export const trashChat = (): undefined | Promise<Document[]> => {
  if (game.messages?.size) return game.messages?.documentClass.deleteDocuments([], { deleteAll: true });
};

/**
 * Delays execution so the UI can catch up.
 * @returns {Promise} The delay.
 */
export const waitForInput = () => delay(inputDelay);

export const waitFor = async (predicate: () => boolean, { timeout = 2000, interval = 50 } = {}) => {
  const start = Date.now();
  while (!predicate() && Date.now() - start < timeout) {
    await delay(interval);
  }
};

/**
 * Poll the DOM until a selector matches an element, or `timeout` elapses.
 *
 * Returns the matched element, or `null` if the timeout elapses first.
 * @param selector - A CSS selector to look up via `document.querySelector`.
 * @param opts.timeout - Max wait in ms. Default 2000.
 * @param opts.interval - Poll interval in ms. Default 50.
 */
export const waitForElement = async <T extends Element = HTMLElement>(
  selector: string,
  { timeout = 2000, interval = 50 }: { timeout?: number; interval?: number } = {},
): Promise<T | null> => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const el = document.querySelector(selector) as T | null;
    if (el) return el;
    await delay(interval);
  }
  return null;
};

/**
 * Poll until `predicate` returns truthy, or `timeout` elapses.
 *
 * Use this instead of fixed delays when waiting on async side effects
 * (chat message creation, document updates, UI re-renders) so tests are
 * deterministic rather than timing-dependent.
 * @param predicate - Condition to wait for.
 * @param opts.timeout - Max wait in ms. Default 10000.
 * @param opts.interval - Poll interval in ms. Default 50.
 * @returns The final value of the predicate (truthy if condition was met).
 */
export const waitUntil = async (
  predicate: () => boolean,
  { timeout = 10_000, interval = 50 }: { timeout?: number; interval?: number } = {},
): Promise<boolean> => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await delay(interval);
  }
  return Boolean(predicate());
};

export const openWindows = (className: string) =>
  Array.from(foundry.applications.instances.values()).filter((o) => o.options.classes.includes(className));

export const openDialogs = () => Object.values(ui.windows).filter((o) => o.options.classes.includes("dialog"));

export const openV2AppsByClass = (className: string) =>
  Array.from(foundry.applications.instances.values()).filter((o) => o.options.classes.includes(className));

export const openV2Dialogs = () => openV2AppsByClass("dialog");

export const closeDialogs = async () => {
  for (const o of openDialogs()) {
    await o.close();
  }
};

export const closeV2Dialogs = async () => {
  for (const o of openV2Dialogs()) {
    await o.close();
  }
};

export const closeSheets = async () => {
  for (const w of openWindows("sheet")) {
    await w.close();
  }
  waitForInput();
};

/**
 * Gets the active notifications from the UI. Needed because Foundry no longer
 * allows accessing the Notification class values directly.
 * @returns {HTMLElement[]} An array of active notification elements.
 */
export const getActiveNotifications = (): HTMLElement[] =>
  Array.from(document.querySelectorAll("#notifications li").values() as unknown as HTMLElement[]);

/**
 * Checks if an object is a likely to be a Notification since Foundry
 * no longer allows accessing the Notification class values directly.
 * @param obj
 */
export const objectIsNotification = (obj: unknown): obj is Notification =>
  typeof (obj as Record<string, unknown>)?.message === "string" &&
  typeof (obj as Record<string, unknown>)?.type === "string" &&
  typeof (obj as Record<string, unknown>)?.remove === "function";

/**
 * Returns the random number required to roll a specific number on a die.
 * This function is used to replace the `CONFIG.Dice.randomUniform` function as
 * it is then fed into the `randomFace` function of a DiceTerm.
 * @param {number} requiredResult - The specific number you want to roll (e.g. 3 for rolling a 3 on a d6).
 * @param {number} diceFaces - The number of faces on the dice. (e.g. 6 for a d6)
 */
export const rollSpecificNumber = (requiredResult: number, diceFaces: number) => 1 - requiredResult / diceFaces;

/**
 * MOCKING HELPERS
 */

// A created actor is never undefined here, and tests use the system's actor class.
export const createMockActorKey = async (type: "character" | "monster", data: object = {}, key = "") =>
  (await CONFIG.Actor.documentClass.create({
    ...data,
    name: `Test Actor ${key}`,
    type,
  })) as OseActor;

export const createWorldTestItem = async (type: string, name = `New World Test ${type.capitalize()}`) =>
  CONFIG.Item.documentClass.create({
    type,
    name,
  });

export const createActorTestItem = async (
  actor: StoredDocument<Actor> | undefined,
  type: string,
  name = `New Actor Test ${type.capitalize()}`,
  data: object = {},
) => actor?.createEmbeddedDocuments("Item", [{ type, name, ...data }]);

export const createMockMacro = async () =>
  CONFIG.Macro.documentClass.create({
    name: `Mock Macro ${foundry.utils.randomID()}`,
    type: "script",
    command: "console.log('Testing Macro');",
  });

export const createMockScene = async () => {
  const scene = await CONFIG.Scene.documentClass.create({ name: "Mock Scene", tokenVision: true });
  // Foundry ignores a scene switch while the last scene is still clearing.
  await waitUntil(() => !canvas?.loading);
  await scene?.view();
  await waitUntil(() => Boolean(canvas?.ready) && canvas?.scene?.id === scene?.id);
  return scene;
};

export const getMockActorKey = async (key: string) => game.actors?.getName(`Test Actor ${key}`);

export const createMockCompendium = async (
  type: CompendiumCollection.Metadata["type"],
  // eslint-disable-next-line unicorn/consistent-function-scoping
): Promise<CompendiumCollection> =>
  // eslint-disable-next-line no-undef
  foundry.documents.collections.CompendiumCollection.createCompendium({
    label: "Test Compendium",
    name: "testcompendium",
    type,
    path: "",
    private: false,
    package: "world",
  });

// eslint-disable-next-line unicorn/consistent-function-scoping
export const cleanUpCompendium = async () => game.packs.get("world.testcompendium")?.deleteCompendium();

/**
 * CLEANUP HELPERS
 */

export const cleanUpMacros = async () => {
  const mockMacros = game.macros?.filter((o) => o.name?.includes("Mock Macro"));
  for (const o of mockMacros || []) {
    await o.delete();
  }
  return true;
};

export const cleanUpActorsByKey = async (key: string) => {
  for (const a of game.actors?.filter((a) => a.name === `Test Actor ${key}`) ?? []) {
    // Guard: re-fetch by id so a concurrent/earlier deletion can't throw
    // 'Actor "<id>" does not exist!' when cleanup runs more than once.
    if (game.actors?.get(a.id)) await a.delete();
  }
};

export const cleanUpWorldItems = async () => {
  for (const a of game.items?.filter((a) => a?.name?.includes("New World Test")) ?? []) {
    await a.delete();
  }
};

export const cleanUpScenes = async () => {
  for (const s of game.scenes?.filter((s) => s.name === "Mock Scene") ?? []) {
    await s.delete();
  }
};

/**
 * CONSTS
 */
export const itemTypes = new Set(["spell", "ability", "armor", "weapon", "item", "container"]);
