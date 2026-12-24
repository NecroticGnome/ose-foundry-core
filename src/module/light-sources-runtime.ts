/**
 * @file Document-facing light source helpers.
 */
import {
  isLit,
  type LightState,
  largestLitLight,
  parseLight,
  planAdvanceLights,
  type SceneGridLike,
  tokenLightChanges,
} from "./light-sources";

type TokenLight = { dim: number; bright: number };

type LightTokenDocument = {
  light?: { dim?: unknown; bright?: unknown };
  flags?: Record<string, Record<string, unknown>>;
  getFlag?: (scope: string, key: string) => unknown;
  parent?: { grid?: SceneGridLike };
  actor?: LightActor | null;
  update: (data: unknown) => Promise<unknown>;
};

type LightTokenPlaceable = {
  isOwner: boolean;
  document: LightTokenDocument;
};

type LightItem = {
  id: string;
  name?: string;
  system?: {
    light?: unknown;
    quantity?: { value?: number | null };
  };
  parent?: {
    getActiveTokens?: () => Iterable<LightTokenPlaceable>;
  };
  update: (data: unknown) => Promise<unknown>;
};

type LightActor = {
  name?: string;
  items?: Iterable<LightItem>;
  getActiveTokens?: () => Iterable<LightTokenPlaceable>;
};

const SAVED_LIGHT_FLAG = "lightSourcePrevious";

const flagScope = () => {
  const game = (globalThis as { game?: { system?: { id?: string } } }).game;
  return game?.system?.id ?? "ose";
};

const savedLight = (value: unknown): TokenLight | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as { dim?: unknown; bright?: unknown };
  const dim = Number(raw.dim);
  const bright = Number(raw.bright);
  if (!Number.isFinite(dim) || !Number.isFinite(bright)) return null;
  return { dim: Math.max(0, dim), bright: Math.max(0, bright) };
};

const readSavedLight = (document: LightTokenDocument) => {
  const scope = flagScope();
  const value = document.getFlag?.(scope, SAVED_LIGHT_FLAG) ?? document.flags?.[scope]?.[SAVED_LIGHT_FLAG];
  return savedLight(value);
};

const currentTokenLight = (document: LightTokenDocument): TokenLight => {
  const dim = Number(document.light?.dim);
  const bright = Number(document.light?.bright);
  return {
    dim: Number.isFinite(dim) ? Math.max(0, dim) : 0,
    bright: Number.isFinite(bright) ? Math.max(0, bright) : 0,
  };
};

/** Advance every lit light item on an actor by one turn. */
export const advanceLightSources = async (actor: { items?: Iterable<LightItem> }) => {
  const items = [...(actor.items ?? [])];
  const plan = planAdvanceLights(items);
  for (const update of plan.updates) {
    const item = items.find((candidate) => candidate.id === update._id);
    await item?.update(update);
  }
  return plan;
};

const applyTokenLight = async (document: LightTokenDocument, best: LightState | null, scope: string) => {
  const previous = readSavedLight(document);

  if (best) {
    const update: Record<string, unknown> = {
      light: tokenLightChanges(best, document.parent?.grid),
    };
    if (!previous) {
      update.flags = { [scope]: { [SAVED_LIGHT_FLAG]: currentTokenLight(document) } };
    }
    await document.update(update);
    return update;
  }
  if (!previous) return null;

  const update: Record<string, unknown> = {
    light: previous,
    flags: { [scope]: { [SAVED_LIGHT_FLAG]: null } },
  };
  await document.update(update);
  return update;
};

/**
 * Apply the actor's widest lit radius to every active owned token. The first
 * light applied remembers the token's own light, and the last light going out
 * restores it. With no lit items and nothing saved, token light is untouched.
 */
export const reconcileActorLight = async (actor: LightActor, options: { excludeItemId?: string } = {}) => {
  const tokens = [...(actor.getActiveTokens?.() ?? [])].filter((token) => token.isOwner);
  if (tokens.length === 0) return [];

  const items = [...(actor.items ?? [])].filter((item) => item.id !== options.excludeItemId);
  const best = largestLitLight(items);
  const scope = flagScope();
  const updates: Record<string, unknown>[] = [];

  for (const token of tokens) {
    const update = await applyTokenLight(token.document, best, scope);
    if (update) updates.push(update);
  }

  return updates;
};

/** Apply the actor's current light to one token document, such as a newly created token. */
export const applyActorLightToToken = async (document: LightTokenDocument, actor = document.actor) => {
  if (!actor) return null;
  const best = largestLitLight(actor.items ?? []);
  if (!best) return null;
  return applyTokenLight(document, best, flagScope());
};

/** Apply light to a newly created token only on the client that created it. */
export const reconcileCreatedTokenLightForUser = (document: LightTokenDocument, userId: unknown) => {
  const currentUserId = (globalThis as { game?: { user?: { id?: string } } }).game?.user?.id;
  if (typeof userId !== "string" || userId !== currentUserId) return Promise.resolve(null);
  return applyActorLightToToken(document);
};

export interface LightTurnEntry {
  actor: string;
  item: string;
  remaining: number;
  burntOut: boolean;
}

/** Advance every party member's lit light sources and report what changed. */
export const advancePartyLightSources = async (actors: Iterable<LightActor>): Promise<LightTurnEntry[]> => {
  const entries: LightTurnEntry[] = [];
  for (const actor of actors) {
    const litBefore = [...(actor.items ?? [])].filter((item) => isLit(parseLight(item.system?.light)));
    const plan = await advanceLightSources(actor);
    const burntOut = new Set(plan.extinguished);
    for (const item of litBefore) {
      entries.push({
        actor: actor.name ?? "",
        item: item.name ?? item.id,
        remaining: parseLight(item.system?.light).remaining,
        burntOut: burntOut.has(item.id),
      });
    }
  }
  return entries;
};

/** Run actor light reconciliation only on the client that changed the item. */
export const reconcileItemLightForUser = (
  item: { parent?: LightActor },
  userId: unknown,
  options: { excludeItemId?: string } = {},
) => {
  const currentUserId = (globalThis as { game?: { user?: { id?: string } } }).game?.user?.id;
  if (typeof userId !== "string" || userId !== currentUserId) return Promise.resolve([]);
  const actor = item.parent;
  if (!actor) return Promise.resolve([]);
  return reconcileActorLight(actor, options);
};
