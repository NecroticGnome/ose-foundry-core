/**
 * @file Document-facing turn processing for registered conditions.
 */
import { applyCondition, type ConditionActor, conditionsForTiming, parseConditions, saveTarget } from "./conditions";

type CombatantLike = { actor?: unknown };

/** Read and validate the condition registry from world settings. */
const registeredConditions = () => {
  const settings = game.settings as unknown as { get(namespace: string, key: string): unknown };
  return parseConditions(settings.get(game.system.id, "conditions"));
};

/** Register the condition settings. */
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
    if (target !== null && actor.rollSave) {
      const roll = await actor.rollSave(condition.save, {
        fastForward: true,
        chatMessage: false,
        ...condition.saveOptions,
      });
      const total = Number(roll?.total);
      if (Number.isFinite(total) && total >= target) {
        await applyCondition(actor, condition, false);
        await ChatMessage.create({
          content: game.i18n.format("OSE.conditions.Cleared", { condition: label }),
          speaker: { alias: "OSE" },
        });
      }
    }
  }
};

/** Process timed conditions for one combatant at one turn phase. */
export const processConditionTurn = async (combatant: CombatantLike | null | undefined, timing: "start" | "end") => {
  if (!game.user?.isActiveGM) return [];
  const settings = game.settings as unknown as { get(namespace: string, key: string): unknown };
  if (!settings.get(game.system.id, "conditionTurns")) return [];
  const actor = combatant?.actor as ConditionActor | null | undefined;
  if (!actor) return [];
  const registry = registeredConditions();
  const processed: string[] = [];
  for (const condition of conditionsForTiming(registry, actor, timing)) {
    await resolveTimedCondition(actor, condition);
    processed.push(`${timing}:${condition.id}`);
  }
  return processed;
};
