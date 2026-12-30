/**
 * @file Hovering at Death's Door optional rule (Player's Book).
 */

type Status = "unconscious" | "dead" | "awake";
type Result = { hp: number; status?: Status };

const DEATH = -10;

export const deathsDoorOn = () => !!game.settings.get(game.system.id, "deathsDoor");

// HP after damage (negative heals); healing below 1hp wakes with 1hp.
export const deathsDoor = (value: number, damage: number, max: number): Result => {
  if (damage < 0 && value <= 0) return { hp: 1, status: "awake" };
  const hp = Math.min(value - damage, max);
  if (damage <= 0 || hp > 0) return { hp };
  if (hp >= -3) return { hp, status: "unconscious" };
  return { hp: Math.max(hp, DEATH), status: "dead" };
};

export const bleed = (value: number): Result =>
  value - 1 <= DEATH ? { hp: DEATH, status: "dead" } : { hp: value - 1 };

const STATUSES: Record<Status, [string, boolean][]> = {
  unconscious: [
    ["unconscious", true],
    ["bleeding", true],
  ],
  // Dead first, so the bind hook ignores the bleeding removal.
  dead: [
    ["dead", true],
    ["bleeding", false],
  ],
  awake: [
    ["dead", false],
    ["unconscious", false],
    ["bleeding", false],
  ],
};

export const applyDeathsDoor = async (actor: Actor, { hp, status }: Result) => {
  await actor.update({ "system.hp.value": hp });
  for (const [id, active] of status ? STATUSES[status] : []) await actor.toggleStatusEffect(id, { active });
};

// Loses 1hp per round while bleeding.
export const bleedCombatants = async (combat: Combat) => {
  if (!deathsDoorOn()) return;
  const actors = new Set(combat.combatants.map((c) => c.actor));
  for (const actor of actors) {
    if (actor?.type !== "character" || !actor.statuses.has("bleeding") || actor.statuses.has("dead")) continue;
    await applyDeathsDoor(actor, bleed(actor.system.hp.value));
  }
};

// Removing Bleeding binds the wounds: roll the turns until waking.
export const onBindWounds = (effect: ActiveEffect, _options: object, userId: string) => {
  const actor = effect.parent;
  if (userId !== game.userId || !deathsDoorOn() || !effect.statuses.has("bleeding")) return;
  if (!(actor instanceof Actor) || actor.type !== "character" || actor.statuses.has("dead")) return;
  if (actor.system.hp.value > 0) return;
  new Roll("1d6").toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: game.i18n.format("OSE.DeathsDoor.Bound", { name: actor.name }),
  });
};
