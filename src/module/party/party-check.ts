/**
 * @file Rules for a group check: the GM names a check, then each player rolls their own die.
 */
import type { Attribute, ExplorationSkill, RollType, Save } from "../config";

/** How a check is compared with its target. `check` is the score rule with natural 1 and 20. */
export type CheckDirection = RollType | "check";

export type CheckSourceType = "exploration" | "score" | "save" | "ability";
export type CheckSource = { type: CheckSourceType; key: string };

export interface PartyCheck {
  label: string;
  source: CheckSource;
}

export interface PartyCheckAbility {
  name: string;
  type: string;
  system?: {
    roll?: string;
    rollType?: RollType | "";
    rollTarget?: number | null;
    effectiveTarget?: number | null;
  };
}

export interface PartyCheckActor {
  id: string;
  name: string;
  ownership?: Record<string, number | undefined>;
  system?: {
    exploration?: Partial<Record<ExplorationSkill, number>>;
    scores?: Partial<Record<Attribute, { value?: number }>>;
    saves?: Partial<Record<Save, { value?: number }>>;
  };
  items?: Iterable<PartyCheckAbility>;
}

/** One actor's own die and target, taken from the source the GM chose. */
export interface ActorCheck {
  actorId: string;
  name: string;
  formula: string;
  direction: CheckDirection;
  target: number;
}

const sourceTypes: CheckSourceType[] = ["exploration", "score", "save", "ability"];

const finite = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

const findAbility = (actor: PartyCheckActor, name: string): PartyCheckAbility | undefined => {
  const wanted = name.trim().toLowerCase();
  for (const item of actor.items ?? []) {
    if (item.type === "ability" && item.name.trim().toLowerCase() === wanted) return item;
  }
  return undefined;
};

/** Normalize untrusted dialog data. The formula comes from the source, never from the dialog. */
export const parsePartyCheck = (value: unknown): PartyCheck | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const label = String(raw.label ?? "").trim();
  const combined = String(raw.source ?? "");
  const separator = combined.indexOf(":");
  if (separator < 1) return null;
  const type = combined.slice(0, separator) as CheckSourceType;
  if (!sourceTypes.includes(type) || !label) return null;
  let key: string;
  try {
    key = decodeURIComponent(combined.slice(separator + 1)).trim();
  } catch {
    return null;
  }
  return key ? { label, source: { type, key } } : null;
};

/** Names of rollable abilities in the party, including class skills with their own die and target. */
export const abilityChoices = (actors: PartyCheckActor[]): string[] => {
  const names = new Map<string, string>();
  for (const actor of actors) {
    for (const item of actor.items ?? []) {
      const key = item.name.trim().toLowerCase();
      if (item.type === "ability" && item.system?.roll && !names.has(key)) names.set(key, item.name);
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b));
};

/** A target is a number the system already stores or derives, never a fresh table. */
export const targetFor = (actor: PartyCheckActor, source: CheckSource): number | null => {
  if (source.type === "exploration") return finite(actor.system?.exploration?.[source.key as ExplorationSkill]);
  if (source.type === "score") return finite(actor.system?.scores?.[source.key as Attribute]?.value);
  if (source.type === "save") return finite(actor.system?.saves?.[source.key as Save]?.value);
  const ability = findAbility(actor, source.key);
  return finite(ability?.system?.effectiveTarget ?? ability?.system?.rollTarget);
};

/** Die and comparison for one actor. Ability items carry their own formula, so a d6 thief variant keeps its die. */
export const checkForActor = (actor: PartyCheckActor, source: CheckSource): ActorCheck | null => {
  const target = targetFor(actor, source);
  if (target === null) return null;
  const base = { actorId: actor.id, name: actor.name, target };
  if (source.type === "ability") {
    const ability = findAbility(actor, source.key);
    const formula = ability?.system?.roll?.replace(/\s/g, "") ?? "";
    const direction = ability?.system?.rollType;
    if (!formula || !direction) return null;
    return { ...base, formula, direction };
  }
  if (source.type === "exploration") return { ...base, formula: "1d6", direction: "below" };
  if (source.type === "save") return { ...base, formula: "1d20", direction: "above" };
  return { ...base, formula: "1d20", direction: "check" };
};

/** Name shown for the chosen source: a localized skill, score or save name, or the ability's own name. */
const sourceLabel = (source: CheckSource): string => {
  if (source.type === "exploration") {
    const key = CONFIG.OSE.exploration_skills[source.key as ExplorationSkill];
    return key ? game.i18n.localize(key) : source.key;
  }
  if (source.type === "score") {
    const key = CONFIG.OSE.scores[source.key as Attribute];
    return key ? game.i18n.localize(key) : source.key;
  }
  if (source.type === "save") {
    const key = CONFIG.OSE.saves_long[source.key as Save];
    return key ? game.i18n.localize(key) : source.key;
  }
  return source.key;
};

/** The public card names the check and the source being rolled, never actors or outcomes. */
export const partyCheckCard = (check: PartyCheck): string => {
  const prompt = game.i18n.format("OSE.partyCheck.RollPrompt", { ability: sourceLabel(check.source) });
  return `<p><strong>${escapeHtml(check.label)}</strong></p><p>${escapeHtml(prompt)}</p>`;
};

/** Each actor's owner receives only their own die and target. */
export const partyCheckInstruction = (check: PartyCheck, checkForOne: ActorCheck): string => {
  const directionKey =
    checkForOne.direction === "above"
      ? "OSE.roll.direction.orHigher"
      : checkForOne.direction === "result"
        ? "OSE.roll.direction.exactly"
        : "OSE.roll.direction.orLower";
  const direction = game.i18n.format(directionKey, { target: String(checkForOne.target) });
  const instruction = game.i18n.format("OSE.partyCheck.RollOwn", {
    formula: checkForOne.formula,
    direction,
    ability: sourceLabel(check.source),
  });
  const scoreNote =
    checkForOne.direction === "check" ? `<p>${escapeHtml(game.i18n.localize("OSE.partyCheck.ScoreNote"))}</p>` : "";
  return `<p><strong>${escapeHtml(check.label)}</strong></p><p>${escapeHtml(instruction)}</p>${scoreNote}`;
};

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
