/**
 * @file Generic light-source lifetime helpers.
 *
 * A light source is a physical item with a number of turns remaining. Abstract
 * helpers plan updates; document writes stay at the edge so the rules can be
 * tested without a live world.
 */
export interface LightState {
  active: boolean;
  turns: number;
  remaining: number;
  radius: number;
}

const DEFAULT_LIGHT: LightState = { active: false, turns: 0, remaining: 0, radius: 0 };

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

/** Foundry token light fields. Radius is stored in scene units by the item. */
export const tokenLightChanges = (light: LightState) => ({
  dim: isLit(light) ? light.radius : 0,
  bright: 0,
});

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
