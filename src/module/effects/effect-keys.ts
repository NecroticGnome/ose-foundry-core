/**
 * @file Attribute keys suggested in the Active Effect editor, per actor type.
 */
import { spellLevels } from "../classes/spells";
import OSE from "../config";

export interface EffectKey {
  key: string;
  label: string;
  data?: Record<string, string | number>;
}

const shared = (maxSpellLevel: number): EffectKey[] => [
  { key: "system.hp.max", label: "OSE.HealthMax" },
  { key: "system.hp.value", label: "OSE.Health" },
  { key: "system.hp.hd", label: "OSE.HitDice" },
  { key: "system.thac0.value", label: "OSE.Thac0" },
  { key: "system.thac0.bba", label: "OSE.AB" },
  { key: "system.thac0.mod.melee", label: "OSE.MeleeBonus" },
  { key: "system.thac0.mod.missile", label: "OSE.MissileBonus" },
  { key: "system.damage.mod.melee", label: "OSE.MeleeDamageBonus" },
  { key: "system.damage.mod.missile", label: "OSE.MissileDamageBonus" },
  ...Object.entries(OSE.saves_long).map(([s, label]) => ({ key: `system.saves.${s}.value`, label })),
  { key: "system.initiative.mod", label: "OSE.InitiativeBonus" },
  { key: "system.movement.base", label: "OSE.movement.base" },
  ...spellLevels(maxSpellLevel).map((level) => ({
    key: `system.spells.${level}.max`,
    label: "OSE.classes.changes.SpellSlots",
    data: { level },
  })),
];

/** `maxSpellLevel` is the highest spell slot level to offer. */
export const effectKeys = (type: "character" | "monster", maxSpellLevel = 6): EffectKey[] =>
  type === "monster"
    ? [
        ...shared(maxSpellLevel),
        { key: "system.ac.value", label: "OSE.ArmorClass" },
        { key: "system.aac.value", label: "OSE.effects.keys.aac" },
        { key: "system.details.morale", label: "OSE.details.morale" },
        { key: "system.details.xp", label: "OSE.details.experience.award" },
      ]
    : [
        ...Object.entries(OSE.scores).map(([s, label]) => ({ key: `system.scores.${s}.value`, label })),
        ...shared(maxSpellLevel),
        { key: "system.ac.mod", label: "OSE.ArmorClassBonus" },
        ...Object.entries(OSE.exploration_skills).map(([e, label]) => ({ key: `system.exploration.${e}`, label })),
        { key: "system.details.xp.bonus", label: "OSE.details.experience.bonus" },
        { key: "system.details.xp.share", label: "OSE.details.experience.share" },
        { key: "system.details.magic.bonus", label: "OSE.details.magic.bonus" },
        { key: "system.encumbrance.max", label: "OSE.effects.keys.encumbranceMax" },
        ...(OSE.encumbrance.type === "itembased"
          ? [{ key: "system.encumbrance.packedMax", label: "OSE.effects.keys.encumbrancePackedMax" }]
          : []),
        { key: "system.retainer.loyalty", label: "OSE.Loyalty" },
      ];
