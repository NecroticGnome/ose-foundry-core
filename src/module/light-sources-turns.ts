/**
 * @file Advance light sources when OSR Helper completes a dungeon turn.
 */

type DungeonTurnActor = {
  items?: Iterable<{
    id: string;
    system?: { light?: unknown };
    update: (data: unknown) => Promise<unknown>;
  }>;
};

type DungeonTurnWatcherOptions = {
  isModuleActive: () => boolean;
  isActiveGM: () => boolean;
  getParty: () => Iterable<DungeonTurnActor>;
  advance: (actor: DungeonTurnActor) => Promise<unknown>;
};

const TURN_DATA_KEY = "osr-helper.turnData";

const dungeonTotal = (value: unknown): number | null => {
  if (!value || typeof value !== "object") return null;
  const dungeon = (value as { dungeon?: unknown }).dungeon;
  if (!dungeon || typeof dungeon !== "object") return null;
  const total = Number((dungeon as { total?: unknown }).total);
  return Number.isFinite(total) && total >= 0 ? total : null;
};

/**
 * Watch OSR Helper's dungeon counter. A forward delta advances each party
 * actor that many turns. Initial state, resets, and missing counters only
 * resync the cached value.
 */
export const createDungeonTurnWatcher = ({
  isModuleActive,
  isActiveGM,
  getParty,
  advance,
}: DungeonTurnWatcherOptions) => {
  let lastTotal: number | null = null;

  const resync = (value: unknown) => {
    lastTotal = dungeonTotal(value);
  };

  const onUpdateSetting = async (setting: { key?: string } | undefined, value: unknown): Promise<number> => {
    if (!isModuleActive()) {
      lastTotal = null;
      return 0;
    }
    if (setting?.key !== TURN_DATA_KEY || !isActiveGM()) return 0;

    const next = dungeonTotal(value);
    if (next === null) {
      lastTotal = null;
      return 0;
    }

    const previous = lastTotal;
    lastTotal = next;
    if (previous === null || next <= previous) return 0;

    const delta = next - previous;
    for (const actor of getParty()) {
      for (let turn = 0; turn < delta; turn += 1) await advance(actor);
    }
    return delta;
  };

  return { onUpdateSetting, resync };
};
