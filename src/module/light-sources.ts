/**
 * @file Generic light-source lifetime helpers.
 *
 * A light source is a physical item with a number of turns remaining. Radius
 * is stored in feet, the unit OSE rules use. Abstract helpers plan updates;
 * document writes stay at the edge so the rules can be tested without a live
 * world.
 */
export interface LightState {
  active: boolean;
  turns: number;
  remaining: number;
  radius: number;
}

export interface SceneGridLike {
  units?: string;
}

const DEFAULT_LIGHT: LightState = { active: false, turns: 0, remaining: 0, radius: 0 };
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
    active: raw.active === true,
    turns: number("turns"),
    remaining: number("remaining"),
    radius: number("radius"),
  };
};

/** A light is lit only while active, with fuel left, and with a positive radius. */
export const isLit = (light: LightState) => light.active && light.remaining > 0 && light.radius > 0;

/** Foundry token light fields. Convert feet to the scene's display unit only. */
export const tokenLightChanges = (light: LightState, grid?: SceneGridLike) => {
  const feetPerUnit = FEET_PER_SCENE_UNIT[String(grid?.units ?? "").trim().toLowerCase()] ?? 1;
  return {
    dim: isLit(light) ? Math.max(0, light.radius / feetPerUnit) : 0,
    bright: 0,
  };
};

/** Whether an item carries actual light-source data rather than blank defaults. */
export const hasLightSourceData = (value: unknown): boolean => {
  const light = parseLight(value);
  return light.active || light.turns > 0 || light.remaining > 0 || light.radius > 0;
};

/** Whether an update payload touches `system.light`, nested or dotted. */
export const hasLightChange = (change: unknown, path: readonly string[] = []): boolean => {
  if (!change || typeof change !== "object") return false;
  return Object.entries(change).some(([key, value]) => {
    const next = [...path, key];
    const field = next.join(".");
    return field === "system.light" || field.startsWith("system.light.") || hasLightChange(value, next);
  });
};

/** Advance one turn. A source at zero goes dark and stays at zero. */
export const advanceLight = (light: LightState) => {
  const next = { ...light };
  if (!next.active || next.remaining <= 0) return next;
  next.remaining = Math.max(0, next.remaining - 1);
  if (next.remaining === 0) next.active = false;
  return next;
};

/** Plan light updates for a collection of items with `system.light`. */
export const planAdvanceLights = (items: Iterable<{ id: string; system?: { light?: unknown } }>) => {
  const updates: { _id: string; "system.light": LightState }[] = [];
  const extinguished: string[] = [];
  for (const item of items) {
    const before = parseLight(item.system?.light);
    if (!before.active || before.remaining <= 0) continue;
    const after = advanceLight(before);
    updates.push({ _id: item.id, "system.light": after });
    if (before.remaining > 0 && after.remaining === 0) extinguished.push(item.id);
  }
  return { updates, extinguished };
};
