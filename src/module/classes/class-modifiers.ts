/**
 * @file Pure helpers for class-item modifier Active Effects.
 */
import { effectKeys } from "../effects/effect-keys";
import { buildEffectData, type Change, readChanges } from "./effects";

export interface ClassModifier {
  key: string;
  value: number;
}

/** Numeric attribute paths offered to the class modifier table. */
export const classModifierKeys = () =>
  [...new Set([...effectKeys("character"), ...effectKeys("monster")].map((entry) => entry.key))].filter((key) =>
    /^system\./.test(key),
  );

/** Numeric changes from a class modifier effect, in stored order. */
export const readClassModifiers = (effect: { changes?: unknown; system?: { changes?: unknown } } | null | undefined) =>
  readChanges(effect ?? {})
    .filter((change) => typeof change.value === "number" || /^-?\d+(?:\.\d+)?$/.test(String(change.value)))
    .map((change) => ({ key: change.key, value: Number(change.value) }))
    .filter((change) => Number.isFinite(change.value));

/** Replace one key, keeping row order and dropping zero values. */
export const setClassModifier = (modifiers: ClassModifier[], key: string, value: number): ClassModifier[] => {
  const rows = modifiers.filter((modifier) => modifier.key !== key);
  const index = modifiers.findIndex((modifier) => modifier.key === key);
  const row = { key, value };
  if (!value) return rows;
  if (index < 0) return [...rows, row];
  rows.splice(Math.min(index, rows.length), 0, row);
  return rows;
};

/** Effect changes for storage, mapped back to the shared Change shape. */
export const classModifierChanges = (modifiers: ClassModifier[]): Change[] =>
  modifiers.map(({ key, value }) => ({ key, type: "add", value }));

/** A transferred Active Effect owned by the class item. */
export const classModifierEffectData = (name: string, modifiers: ClassModifier[], generation: number) =>
  buildEffectData(name, classModifierChanges(modifiers), generation, {
    transfer: true,
    flags: { [game.system.id]: { classModifiers: true } },
  });
