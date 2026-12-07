/**
 * @file Document-facing turn processing for registered conditions.
 */
import { applyCondition, type ConditionActor, conditionsForTiming, parseConditions, saveTarget } from "./conditions";

type CombatLike = {
  turn: number | null;
  round?: number | null;
  previous: { actor?: ConditionActor } | null;
  combatant?: { actor?: ConditionActor };
  getFlag?: (scope: string, key: string) => unknown;
  setFlag?: (scope: string, key: string, value: unknown) => Promise<unknown>;
};

/** Read and validate the condition registry from world settings. */
export const registeredConditions = () => {
  const settings = game.settings as unknown as { get(namespace: string, key: string): unknown };
  return parseConditions(settings.get(game.system.id, "conditions"));
};

/** Register the setting and publish a validated registry on CONFIG.OSE. */
export const registerConditions = () => {
  const settings = game.settings as unknown as {
    register(namespace: string, key: string, config: unknown): void;
  };
  settings.register(game.system.id, "conditions", {
    name: "OSE.Setting.Conditions",
    hint: "OSE.Setting.ConditionsHint",
    scope: "world",
    config: false,
    type: new foundry.data.fields.ArrayField(new foundry.data.fields.ObjectField()),
    default: [],
    restricted: true,
  });
  settings.register(game.system.id, "conditionTurns", {
    name: "OSE.Setting.ConditionTurns",
    hint: "OSE.Setting.ConditionTurnsHint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    restricted: true,
  });
  Object.defineProperty(CONFIG.OSE, "conditions", { configurable: true, get: registeredConditions });
};

/** Which phases a turn change should process, if any. */
export const phasesForChange = (changed: Record<string, unknown> = {}) => {
  if (!("turn" in changed) && !("round" in changed)) return [];
  return ["end", "start"] as const;
};

/** Resolve one condition's optional formula and save, then notify and remove it when cleared. */
export const resolveTimedCondition = async (
  actor: ConditionActor,
  condition: ReturnType<typeof registeredConditions>[number],
) => {
  const label = game.i18n.localize(condition.label);
  const rollData = actor.getRollData?.() ?? {};
  if (condition.formula) {
    const roll = await new Roll(condition.formula, rollData).evaluate();
    await actor.applyDamage?.(Number(roll.total) || 0);
    await ChatMessage.create({
      content: game.i18n.format("OSE.conditions.TurnDamage", { condition: label, total: String(roll.total) }),
      speaker: { alias: "OSE" },
    });
  }
  if (condition.save) {
    const target = saveTarget(actor, condition.save);
    if (target !== null) {
      const save = await new Roll("1d20", rollData).evaluate();
      if (Number(save.total) >= target) {
        await applyCondition(actor, condition, false);
        await ChatMessage.create({
          content: game.i18n.format("OSE.conditions.Cleared", { condition: label }),
          speaker: { alias: "OSE" },
        });
      }
    }
  }
};

/** Process timed conditions for a combat turn change. Active GM only. */
export const processConditionTurn = async (combat: CombatLike, changed: Record<string, unknown> = {}) => {
  if (!game.user?.isActiveGM) return [];
  const phases = phasesForChange(changed);
  if (!phases.length) return [];
  const key = `${combat.round ?? ""}:${combat.turn ?? ""}`;
  if (combat.getFlag?.(game.system.id, "conditionTurn") === key) return [];
  await combat.setFlag?.(game.system.id, "conditionTurn", key);
  const registry = registeredConditions();
  if (!registry.length) return [];
  const processed: string[] = [];
  for (const phase of phases) {
    const actor = phase === "end" ? combat.previous?.actor : combat.combatant?.actor;
    if (!actor) continue;
    for (const condition of conditionsForTiming(registry, actor, phase)) {
      await resolveTimedCondition(actor, condition);
      processed.push(`${phase}:${condition.id}`);
    }
  }
  return processed;
};
