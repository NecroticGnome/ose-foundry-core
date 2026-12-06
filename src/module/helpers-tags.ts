/**
 * @file Contains helpers for tag generation
 */

import type { RollType } from "./config";

const OseTags = {
  /**
   * Returns the formula used for dice roll calculations
   * @param actor - The actor object which owns the item with roll data
   * @param data.roll - The string used to generate a formula
   * @returns tagFormula - The constructed roll formula
   */
  rollTagFormula({
    actor = {},
    data = { roll: "" },
    casterLevel = 0,
  }: {
    actor?: unknown;
    data?: { roll?: string };
    casterLevel?: number;
  } = {}) {
    const formulaData = {
      actor,
      data,
      casterLevel,
    };

    return OseTags.displayFormula(data.roll ?? "", formulaData);
  },

  /** A formula for display (parsed if possible). */
  displayFormula(formula: string, data: object) {
    try {
      return new Roll(formula, data as Record<string, unknown>).formula;
    } catch {
      return formula;
    }
  },

  /**
   * Returns the roll type and target value of rolls
   * @param rollType - Type of roll target used
   * @returns tagTarget - The constructed type and target value
   */
  rollTagTarget({ rollType = "", rollTarget = null }: { rollType?: RollType | ""; rollTarget?: number | null } = {}) {
    // Indexing with "" yields undefined, which the original relies on; preserved.
    const tagTarget = rollTarget === null ? "" : ` ${CONFIG.OSE.roll_type[rollType as RollType]}${rollTarget}`;

    return tagTarget;
  },
};

export default OseTags;
