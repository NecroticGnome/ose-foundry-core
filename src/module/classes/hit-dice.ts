/**
 * @file Hit dice optional rules (Player's Book).
 */

// Re-rolls 1s and 2s until neither remains. A d2 or smaller would never stop.
export const rerollLowHd = (hd: string) => hd.replace(/d(\d+)/, (m, faces) => (Number(faces) > 2 ? `${m}rr<3` : m));

export const rerollLowHdOn = () => !!game.settings.get(game.system.id, "rerollLowHitDice");

// Swaps in the class's advanced die size, keeping the dice count and any bonus.
export const applyAdvancedHd = (hd: string, advancedHitDie: string | undefined, on: boolean) => {
  const size = on ? /d\d+/.exec(advancedHitDie ?? "")?.[0] : undefined;
  return size ? hd.replace(/d\d+/, size) : hd;
};

export const advancedHitDiceOn = () => !!game.settings.get(game.system.id, "advancedHitDice");
