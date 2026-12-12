/**
 * @file Document-facing light source helpers.
 */
import {
  type LightState,
  type SceneGridLike,
  hasLightChange,
  parseLight,
  planAdvanceLights,
  tokenLightChanges,
} from "./light-sources";

type LightTokenPlaceable = {
  isOwner: boolean;
  document: {
    parent?: { grid?: SceneGridLike };
    update: (data: unknown) => Promise<unknown>;
  };
};

type LightItem = {
  id: string;
  system?: { light?: unknown };
  parent?: { getActiveTokens?: () => Iterable<LightTokenPlaceable> };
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
  if (!hasLightChange(change)) return [];
  const light: LightState = parseLight(item.system?.light);
  const tokens = [...(item.parent?.getActiveTokens?.() ?? [])].filter((token) => token.isOwner);
  const updates = await Promise.all(
    tokens.map(async (token) => {
      const update = { light: tokenLightChanges(light, token.document.parent?.grid) };
      await token.document.update(update);
      return update;
    }),
  );
  return updates;
};
