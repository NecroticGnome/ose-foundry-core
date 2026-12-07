/**
 * @file Validated JSON import/export for class level progression rows.
 */
import { type ClassLevelRow, SAVE_KEYS } from "./progression";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Export current rows as plain JSON. Extra fields are ignored. */
export const exportProgression = (levels: ClassLevelRow[]): string =>
  JSON.stringify(
    levels.map((row) => ({
      xp: Number(row.xp) || 0,
      hd: String(row.hd ?? ""),
      hdcon: row.hdcon !== false,
      thac0: Number(row.thac0) || 0,
      bba: Number(row.bba) || 0,
      saves: Object.fromEntries(SAVE_KEYS.map((key) => [key, Number(row.saves?.[key]) || 0])),
      spellSlots: isRecord(row.spellSlots) ? { ...row.spellSlots } : {},
    })),
    null,
    2,
  );

/** Parse and validate imported rows. Malformed JSON or row data throws a readable error. */
export const importProgression = (json: string): ClassLevelRow[] => {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error("Progression is not valid JSON.");
  }
  if (!Array.isArray(value) || value.length === 0) throw new Error("Progression must be a non-empty array of levels.");
  const number = (raw: unknown, field: string, fallback = 0) => {
    if (raw === undefined || raw === null || raw === "") return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) throw new Error(`Level ${field} must be numeric.`);
    return parsed;
  };
  return value.map((entry, index) => {
    if (!isRecord(entry)) throw new Error(`Level ${index + 1} must be an object.`);
    const saves = isRecord(entry.saves) ? entry.saves : {};
    const spellSlots = isRecord(entry.spellSlots) ? entry.spellSlots : {};
    return {
      xp: number(entry.xp, `${index + 1} XP`),
      hd: String(entry.hd ?? ""),
      hdcon: entry.hdcon !== false,
      thac0: number(entry.thac0, `${index + 1} THAC0`),
      bba: number(entry.bba, `${index + 1} attack bonus`),
      saves: Object.fromEntries(SAVE_KEYS.map((key) => [key, number(saves[key], `${index + 1} ${key} save`)])),
      spellSlots: Object.fromEntries(
        Object.entries(spellSlots).map(([level, slots]) => [level, number(slots, `${index + 1} level ${level} slots`)]),
      ),
    };
  });
};
