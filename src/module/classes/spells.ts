/**
 * @file Spell pools: each casting class has its own slots, and each spell is allocated to one.
 */
import { normaliseName } from "./matching";
import { type ClassLevelRow, levelRow } from "./progression";

/** Spell levels "1" to `max` (default 6). */
export const spellLevels = (max: unknown = 6) => {
  const n = Math.floor(Number(max));
  return Array.from({ length: n >= 1 ? n : 6 }, (_, i) => String(i + 1));
};

/** A class's spell levels: up to its Maximum spell level, or its highest level with slots. */
export const classSpellLevels = ({ maxSpellLevel, levels }: { maxSpellLevel?: number; levels: ClassLevelRow[] }) =>
  spellLevels(
    Math.max(
      Number(maxSpellLevel) || 6,
      ...levels.flatMap((r) =>
        Object.entries(r.spellSlots ?? {})
          .filter(([, n]) => n > 0)
          .map(([lvl]) => Number(lvl)),
      ),
    ),
  );

export interface PoolClass {
  id: string;
  name: string;
  key: string;
  spellList: string;
  level: number;
  levels: ClassLevelRow[];
}

export interface PoolSpell {
  id: string;
  lvl: number;
  class: string;
  castAs: string;
  cast: number;
}

export interface SpellPool {
  key: string;
  classId: string;
  name: string;
  list: string;
  slots: Record<string, { max: number; used: number }>;
}

// Explicitly set aside: counts against no pool.
export const NO_POOL = "none";

const isCaster = (c: PoolClass) => c.levels.some((r) => Object.values(r.spellSlots ?? {}).some((n) => n > 0));

/** Builds each caster's pool; `bonus` is slots from effects, per spell level. */
export const buildSpellPools = (classes: PoolClass[], spells: PoolSpell[], bonus: Record<string, number> = {}) => {
  const pools: SpellPool[] = classes.filter(isCaster).map((c) => {
    const row = levelRow(c.levels, c.level);
    const slots = Object.fromEntries(
      Object.entries(row?.spellSlots ?? {})
        .filter(([, n]) => n > 0)
        .map(([lvl, max]) => [lvl, { max, used: 0 }]),
    );
    return { key: c.key || c.id, classId: c.id, name: c.name, list: c.spellList || c.name, slots };
  });
  // effects can't name a pool, so the first one casting at that level takes them.
  for (const [lvl, n] of Object.entries(bonus)) {
    const pool = pools.find((p) => p.slots[lvl]) ?? pools[0];
    if (!pool || !n) continue;
    pool.slots[lvl] = { used: 0, ...pool.slots[lvl], max: Math.max(0, (pool.slots[lvl]?.max ?? 0) + n) };
  }

  const byList = (s: PoolSpell) => pools.find((p) => normaliseName(p.list) === normaliseName(s.class));
  const place = (s: PoolSpell) => {
    if (s.castAs === NO_POOL) return null;
    const chosen = pools.find((p) => p.key === s.castAs);
    if (chosen) return chosen;
    return byList(s) ?? (pools.length === 1 ? pools[0] : null) ?? null;
  };

  const assignment: Record<string, string | null> = {};
  const other: string[] = [];
  // No tabled caster: slots stay hand-entered and nothing is "unallocated".
  if (!pools.length) return { pools, assignment, other };
  for (const s of spells) {
    const pool = place(s);
    assignment[s.id] = pool?.key ?? null;
    if (!pool) {
      other.push(s.id);
      continue;
    }
    const lvl = String(s.lvl);
    pool.slots[lvl] = pool.slots[lvl] ?? { max: 0, used: 0 };
    pool.slots[lvl].used += Number(s.cast) || 0;
  }
  return { pools, assignment, other };
};

// The level a spell is cast at as defined by its pool's class level otherwise returns the provided fallback.
export const casterLevelOf = (
  classes: { id: string; level: number }[],
  pools: SpellPool[],
  assignment: Record<string, string | null>,
  spellId: string,
  fallback: number,
) => {
  const pool = pools.find((p) => p.key === assignment[spellId]);
  if (pool) return classes.find((c) => c.id === pool.classId)?.level || fallback;
  const casterLevels = classes
    .filter((c) => pools.some((p) => p.classId === c.id))
    .map((c) => c.level)
    .filter((level) => level > 0);
  return casterLevels.length ? Math.max(...casterLevels) : fallback;
};

// A monster casts at its set caster level otherwise falling back to the monsters HD count.
export const monsterCasterLevel = (casterLevel: unknown, hd: string) =>
  Number(casterLevel) || Number.parseInt(hd, 10) || 0;
