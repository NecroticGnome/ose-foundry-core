/**
 * @file Generic light-source lifetime helpers.
 *
 * A light source is a physical item with a number of turns remaining. Radius
 * is stored in feet, the unit OSE rules use. Abstract helpers plan updates;
 * document writes stay at the edge so the rules can be tested without a live
 * world.
 */
export interface LightState {
  enabled: boolean;
  active: boolean;
  turns: number;
  remaining: number;
  radius: number;
  usedUpWhenBurntOut: boolean;
}

export interface SceneGridLike {
  units?: string;
}

const DEFAULT_LIGHT: LightState = {
  enabled: false,
  active: false,
  turns: 0,
  remaining: 0,
  radius: 0,
  usedUpWhenBurntOut: false,
};
const FEET_PER_METER = 3.280839895;
const FEET_PER_SCENE_UNIT: Record<string, number> = {
  "": 1,
  "'": 1,
  ft: 1,
  foot: 1,
  feet: 1,
  m: FEET_PER_METER,
  meter: FEET_PER_METER,
  meters: FEET_PER_METER,
  metre: FEET_PER_METER,
  metres: FEET_PER_METER,
};

/** Normalize untrusted light data from old items or imported content. */
export const parseLight = (value: unknown): LightState => {
  if (!value || typeof value !== "object") return { ...DEFAULT_LIGHT };
  const raw = value as Record<string, unknown>;
  const number = (key: keyof LightState) => {
    const parsed = Number(raw[key]);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  };
  return {
    enabled: raw.enabled === true,
    active: raw.active === true,
    turns: number("turns"),
    remaining: number("remaining"),
    radius: number("radius"),
    usedUpWhenBurntOut: raw.usedUpWhenBurntOut === true,
  };
};

/** A light is lit only when enabled, active, fuelled, and with a positive radius. */
export const isLit = (light: LightState) => light.enabled && light.active && light.remaining > 0 && light.radius > 0;

/** Foundry token light fields. Convert feet to the scene's display unit only. */
export const tokenLightChanges = (light: LightState, grid?: SceneGridLike) => {
  const feetPerUnit =
    FEET_PER_SCENE_UNIT[
      String(grid?.units ?? "")
        .trim()
        .toLowerCase()
    ] ?? 1;
  return {
    dim: isLit(light) ? Math.max(0, light.radius / feetPerUnit) : 0,
    bright: 0,
  };
};

/** Fuel to start with when a source is lit: keep remaining, or fill from turns when empty. */
export const startingRemaining = (turns: number, remaining: number): number => {
  if (Number.isFinite(remaining) && remaining > 0) return remaining;
  return Number.isFinite(turns) && turns > 0 ? turns : 0;
};

/** Pick the lit item with the widest radius. Ties keep the first item. */
export const largestLitLight = (items: Iterable<{ system?: { light?: unknown } }>): LightState | null => {
  let best: LightState | null = null;
  for (const item of items) {
    const light = parseLight(item.system?.light);
    if (!isLit(light)) continue;
    if (!best || light.radius > best.radius) best = light;
  }
  return best;
};

/** Advance one turn. A source at zero goes dark and stays at zero. */
export const advanceLight = (light: LightState) => {
  const next = { ...light };
  if (!next.enabled || !next.active || next.remaining <= 0) return next;
  next.remaining = Math.max(0, next.remaining - 1);
  if (next.remaining === 0) next.active = false;
  return next;
};

type LightAdvanceItem = {
  id: string;
  system?: { light?: unknown; quantity?: { value?: number | null } };
};

/**
 * Plan light updates for a collection of items with `system.light`. A burnt
 * out source marked as used up lowers its stack count, and a stack with torches
 * left resets to full turns for the next one.
 */
export const planAdvanceLights = (items: Iterable<LightAdvanceItem>) => {
  const updates: { _id: string; "system.light": LightState; "system.quantity.value"?: number }[] = [];
  const extinguished: string[] = [];
  for (const item of items) {
    const before = parseLight(item.system?.light);
    if (!before.enabled || !before.active || before.remaining <= 0) continue;
    let after = advanceLight(before);
    const burnedOut = before.remaining > 0 && after.remaining === 0;
    if (burnedOut) extinguished.push(item.id);

    const update: { _id: string; "system.light": LightState; "system.quantity.value"?: number } = {
      _id: item.id,
      "system.light": after,
    };

    if (burnedOut && before.usedUpWhenBurntOut) {
      const current = Number(item.system?.quantity?.value);
      const quantity = Number.isFinite(current) ? Math.max(0, Math.floor(current)) : 0;
      const nextQuantity = Math.max(0, quantity - 1);
      update["system.quantity.value"] = nextQuantity;
      if (nextQuantity > 0) {
        after = { ...after, remaining: before.turns };
      }
      update["system.light"] = after;
    }

    updates.push(update);
  }
  return { updates, extinguished };
};
