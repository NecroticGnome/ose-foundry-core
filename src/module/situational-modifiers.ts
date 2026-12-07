/**
 * @file Named situational modifiers on the system's existing roll paths.
 *
 * A modifier is world data, not actor data. It supplies a label and a numeric
 * change to one of the paths the system already reads when rolling. Applying
 * it creates an Active Effect owned by the named modifier, so the same
 * modifier can be toggled on several actors without editing prepared data.
 */
import { tweakFields } from "./effects/tweaks";

export type ModifierTarget =
  | "initiative"
  | "melee"
  | "missile"
  | "meleeDamage"
  | "missileDamage"
  | "ac"
  | "magic"
  | "xp";

export interface SituationalModifier {
  id: string;
  label: string;
  target: ModifierTarget;
  value: number;
}

const ID = /^[a-z0-9][a-z0-9_-]*$/;

/** The roll paths a named modifier may target, from the same table the tweak migration uses. */
export const modifierPaths = (type = "character"): Record<ModifierTarget, string> =>
  Object.fromEntries(
    tweakFields(type)
      .filter((field) => field.id !== "xp")
      .map((field) => [field.id, field.path]),
  ) as Record<ModifierTarget, string>;

/** Coerce untrusted setting data into a modifier, or return null when it is unusable. */
export const parseModifier = (value: unknown): SituationalModifier | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const id = String(raw.id ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const label = String(raw.label ?? "").trim();
  const target = String(raw.target ?? "")
    .trim()
    .toLowerCase() as ModifierTarget;
  const number = Number(raw.value);
  if (!ID.test(id) || !label || !(target in modifierPaths()) || !Number.isFinite(number)) return null;
  return { id, label, target, value: number };
};

/** Parse the setting array, discarding bad entries while preserving order. */
export const parseModifiers = (value: unknown): SituationalModifier[] =>
  (Array.isArray(value) ? value : []).map(parseModifier).filter((m): m is SituationalModifier => !!m);

/** Active Effect changes for a modifier. AC also changes ascending AC so either mode benefits. */
export const modifierChanges = (modifier: SituationalModifier, type = "character") => {
  const path = modifierPaths(type)[modifier.target];
  if (!path) return [];
  const changes = [{ key: path, mode: 2 as const, value: modifier.value }];
  const ac = tweakFields(type).find((field) => field.id === "ac");
  if (modifier.target === "ac" && ac?.twin) changes.push({ key: ac.twin, mode: 2 as const, value: modifier.value });
  return changes;
};

/** Stable effect name and flags for a modifier, so repeat application replaces rather than stacks. */
export const modifierEffectData = (modifier: SituationalModifier, type = "character") => ({
  name: modifier.label,
  icon: "icons/svg/aura.svg",
  flags: { [game.system.id]: { situationalModifier: modifier.id } },
  changes: modifierChanges(modifier, type),
});

/** Find the existing Active Effects that represent one named modifier. */
export const modifierEffects = (actor: { effects?: Iterable<{ flags?: unknown }> }, id: string) => {
  const found: { flags?: unknown }[] = [];
  for (const effect of actor.effects ?? []) {
    const flag = (effect.flags as Record<string, Record<string, string>> | undefined)?.[game.system.id]
      ?.situationalModifier;
    if (flag === id) found.push(effect);
  }
  return found;
};

type EffectRecord = { id?: string; flags?: unknown };

type ModifierActor = {
  effects?: Iterable<EffectRecord>;
  createEmbeddedDocuments?: (type: string, data: unknown[], options?: unknown) => Promise<unknown>;
  deleteEmbeddedDocuments?: (type: string, ids: string[], options?: unknown) => Promise<unknown>;
};

/** A no-duplicate plan for turning one named modifier on or off for an actor. */
export const planModifierSync = (
  actor: ModifierActor,
  modifier: SituationalModifier,
  active: boolean,
  type = "character",
) => {
  const existing = modifierEffects(actor, modifier.id);
  if (active)
    return existing.length
      ? { create: [], deleteIds: [] }
      : { create: [modifierEffectData(modifier, type)], deleteIds: [] };
  return { create: [], deleteIds: existing.map((effect) => String((effect as EffectRecord).id ?? "")).filter(Boolean) };
};

/** Apply a named modifier to an actor as an Active Effect, or remove it when inactive. */
export const applySituationalModifier = async (
  actor: ModifierActor,
  modifier: SituationalModifier,
  active: boolean,
  type = "character",
) => {
  const { create, deleteIds } = planModifierSync(actor, modifier, active, type);
  if (deleteIds.length && actor.deleteEmbeddedDocuments) {
    await actor.deleteEmbeddedDocuments("ActiveEffect", deleteIds);
  }
  if (create.length && actor.createEmbeddedDocuments) {
    await actor.createEmbeddedDocuments("ActiveEffect", create);
  }
  return { created: create.length, deleted: deleteIds.length };
};

/** Register the world setting and publish the registry on CONFIG.OSE. */
export const registerSituationalModifiers = () => {
  const settings = game.settings as unknown as { register(namespace: string, key: string, config: unknown): void };
  settings.register(game.system.id, "situationalModifiers", {
    name: "OSE.Setting.SituationalModifiers",
    hint: "OSE.Setting.SituationalModifiersHint",
    scope: "world",
    config: true,
    type: new foundry.data.fields.ArrayField(new foundry.data.fields.ObjectField()),
    default: [],
    restricted: true,
  });
  Object.defineProperty(CONFIG.OSE, "situationalModifiers", {
    configurable: true,
    get: () => {
      const settings = game.settings as unknown as { get(namespace: string, key: string): unknown };
      return parseModifiers(settings.get(game.system.id, "situationalModifiers"));
    },
  });
};
