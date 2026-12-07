/**
 * @file Document-facing light source helpers.
 */
import { type LightState, parseLight, planAdvanceLights, tokenLightChanges } from "./light-sources";

type LightItem = {
  id: string;
  system?: { light?: unknown };
  parent?: {
    getActiveTokens?: () => Iterable<{ isOwner: boolean; update: (data: unknown) => Promise<unknown> }>;
  };
  update: (data: unknown) => Promise<unknown>;
};

/** Advance every lit light item on an actor by one turn. */
export const advanceLightSources = async (actor: { items?: Iterable<LightItem> }) => {
  const plan = planAdvanceLights(actor.items ?? []);
  for (const update of plan.updates) {
    const item = [...(actor.items ?? [])].find((candidate) => candidate.id === update._id);
    await item?.update(update);
  }
  return plan;
};

/** Mirror an item's light state to active tokens when its light fields change. */
export const syncItemLight = async (
  item: LightItem,
  change: Record<string, unknown> = {},
  _options: unknown = {},
  _userId = "",
) => {
  const keys = Object.keys(change).filter((key) => key.startsWith("system.light"));
  if (!keys.length) return;
  const light: LightState = parseLight(item.system?.light);
  const tokens = [...(item.parent?.getActiveTokens?.() ?? [])].filter((token) => token.isOwner);
  const update = { light: tokenLightChanges(light) };
  await Promise.all(tokens.map((token) => token.update(update)));
  return update;
};
