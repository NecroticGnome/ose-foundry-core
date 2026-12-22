/**
 * @file Generic condition definitions and Active Effect helpers.
 *
 * A condition is world data. It supplies display metadata, optional Active
 * Effect changes, and optional timed rules. The system ships no conditions;
 * worlds and modules decide which conditions their tables need.
 */
import { buildEffectData, type Change, readChanges } from "./classes/effects";
import { effectKeys } from "./effects/effect-keys";

export type ConditionTiming = "start" | "end" | null;

export type ConditionSaveOptions = {
  magic?: boolean;
  poison?: boolean;
};

export interface ConditionDefinition {
  id: string;
  label: string;
  icon: string;
  timing: ConditionTiming;
  formula: string;
  save: string;
  saveOptions: ConditionSaveOptions;
  changes: Change[];
}

const ID = /^[a-z0-9][a-z0-9_-]*$/;
const EMPTY: ConditionDefinition = {
  id: "",
  label: "",
  icon: "",
  timing: null,
  formula: "",
  save: "",
  saveOptions: {},
  changes: [],
};

const effectPaths = () =>
  new Set([...effectKeys("character").map((k) => k.key), ...effectKeys("monster").map((k) => k.key)]);

/** Coerce untrusted setting data into a condition, or return null when unusable. */
export const parseCondition = (value: unknown): ConditionDefinition | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const id = String(raw.id ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const label = String(raw.label ?? "").trim();
  if (!ID.test(id) || !label) return null;
  const timing = raw.timing === "start" || raw.timing === "end" ? raw.timing : null;
  const permitted = effectPaths();
  const changes: Change[] = [];
  for (const entry of Array.isArray(raw.changes) ? raw.changes : []) {
    if (!entry || typeof entry !== "object") return null;
    const change = entry as Record<string, unknown>;
    const key = String(change.key ?? "");
    const type = change.type === "override" ? "override" : "add";
    const number = Number(change.value);
    if (!permitted.has(key) || !Number.isFinite(number)) return null;
    changes.push({ key, type, value: number });
  }
  const rawSaveOptions =
    raw.saveOptions && typeof raw.saveOptions === "object" ? (raw.saveOptions as Record<string, unknown>) : {};
  const saveOptions: ConditionSaveOptions = {};
  if (rawSaveOptions.magic === true) saveOptions.magic = true;
  if (rawSaveOptions.poison === true) saveOptions.poison = true;
  return {
    id,
    label,
    icon: String(raw.icon ?? EMPTY.icon) || "icons/svg/aura.svg",
    timing,
    formula: String(raw.formula ?? "").trim(),
    save: String(raw.save ?? "").trim(),
    saveOptions,
    changes,
  };
};

/** Parse a registry setting array, dropping unusable entries. */
export const parseConditions = (value: unknown): ConditionDefinition[] =>
  (Array.isArray(value) ? value : []).map(parseCondition).filter((c): c is ConditionDefinition => !!c);

/** Active Effect data for a condition. The flag makes repeat application idempotent. */
export const conditionEffectData = (condition: ConditionDefinition) => ({
  ...buildEffectData(condition.label, condition.changes, game.release?.generation ?? 14, {
    flags: { [game.system.id]: { condition: condition.id } },
  }),
  img: condition.icon,
});

/** The effects on an actor that represent one named condition. */
export const conditionEffects = (
  actor: { effects?: Iterable<{ id?: string; flags?: unknown; system?: unknown; changes?: unknown }> },
  id: string,
) => {
  const found: { id?: string; flags?: unknown; system?: unknown; changes?: unknown }[] = [];
  for (const effect of actor.effects ?? []) {
    const flag = (effect.flags as Record<string, Record<string, string>> | undefined)?.[game.system.id]?.condition;
    if (flag === id) found.push(effect);
  }
  return found;
};

export type ConditionActor = {
  type?: string;
  effects?: Iterable<{ id?: string; flags?: unknown; system?: unknown; changes?: unknown }>;
  system?: { saves?: Record<string, { value?: number }> };
  getRollData?: () => Record<string, unknown>;
  applyDamage?: (amount: number) => Promise<unknown>;
  rollSave?: (
    save: string,
    options?: ConditionSaveOptions & { fastForward?: boolean; chatMessage?: boolean },
  ) => Promise<{ total?: number } | undefined>;
  createEmbeddedDocuments?: (type: string, data: unknown[], options?: unknown) => Promise<unknown>;
  deleteEmbeddedDocuments?: (type: string, ids: string[], options?: unknown) => Promise<unknown>;
};

/** Plan condition application. Existing effects are left intact. */
export const planConditionApply = (actor: ConditionActor, condition: ConditionDefinition) =>
  conditionEffects(actor, condition.id).length
    ? { create: [], deleteIds: [] as string[] }
    : { create: [conditionEffectData(condition)], deleteIds: [] as string[] };

/** Plan removal of only the effects that represent the named condition. */
export const planConditionRemove = (actor: ConditionActor, condition: ConditionDefinition) => ({
  create: [] as unknown[],
  deleteIds: conditionEffects(actor, condition.id)
    .map((effect) => String(effect.id ?? ""))
    .filter(Boolean),
});

/** Apply or remove a condition on an actor. */
export const applyCondition = async (actor: ConditionActor, condition: ConditionDefinition, active: boolean) => {
  const plan = active ? planConditionApply(actor, condition) : planConditionRemove(actor, condition);
  if (plan.deleteIds.length && actor.deleteEmbeddedDocuments) {
    await actor.deleteEmbeddedDocuments("ActiveEffect", plan.deleteIds);
  }
  if (plan.create.length && actor.createEmbeddedDocuments) {
    await actor.createEmbeddedDocuments("ActiveEffect", plan.create);
  }
  return { created: plan.create.length, deleted: plan.deleteIds.length };
};

/** The save target OSE rolls under for this actor. Returns null when the save is unknown. */
export const saveTarget = (actor: ConditionActor, save: string) => {
  const value = actor.system?.saves?.[save]?.value;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
};

/** Resolve conditions for a timing phase, filtered by those actually present on the actor. */
export const conditionsForTiming = (registry: ConditionDefinition[], actor: ConditionActor, timing: "start" | "end") =>
  registry.filter((condition) => condition.timing === timing && conditionEffects(actor, condition.id).length > 0);

export { readChanges };
