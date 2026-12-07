/**
 * @file Pure helpers for a single shared die resolved against each party actor.
 */
import type { Attribute, ExplorationSkill } from "../config";

export type CheckSource = { type: "exploration" | "score" | "save"; key: string };
export type CheckMode = "below" | "above";

export interface PartyCheck {
  label: string;
  formula: string;
  mode: CheckMode;
  source: CheckSource;
}

export interface PartyActor {
  id: string;
  name: string;
  system?: {
    exploration?: Partial<Record<ExplorationSkill, number>>;
    scores?: Partial<Record<Attribute, { value?: number }>>;
    saves?: Record<string, { value?: number }>;
  };
}

export interface PartyCheckResult {
  actorId: string;
  name: string;
  target: number | null;
  success: boolean | null;
}

/** Normalize untrusted dialog data into a check request. */
export const parsePartyCheck = (value: unknown): PartyCheck | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const label = String(raw.label ?? "").trim();
  const formula = String(raw.formula ?? "")
    .replace(/\s+/g, "")
    .toLowerCase();
  const combined = String(raw.source ?? "");
  const [sourceType, sourceKey] = combined.includes(":") ? combined.split(":", 2) : [raw.type, raw.key];
  const type = sourceType === "score" || sourceType === "save" ? sourceType : "exploration";
  const key = String(sourceKey ?? "").trim();
  const mode = raw.mode === "above" || (raw.mode === undefined && type === "save") ? "above" : "below";
  if (!label || !/^\d*d\d+(?:[+-]\d+)?$/.test(formula) || !key) return null;
  return { label, formula, mode, source: { type, key } };
};

/** A target is a number already stored on the actor, never a derived guess. */
export const targetFor = (actor: PartyActor, source: CheckSource): number | null => {
  if (source.type === "exploration") {
    const target = actor.system?.exploration?.[source.key as ExplorationSkill];
    return typeof target === "number" && Number.isFinite(target) ? target : null;
  }
  if (source.type === "score") {
    const target = actor.system?.scores?.[source.key as Attribute]?.value;
    return typeof target === "number" && Number.isFinite(target) ? target : null;
  }
  const target = actor.system?.saves?.[source.key]?.value;
  return typeof target === "number" && Number.isFinite(target) ? target : null;
};

/** One die result, compared against each actor's own target. Missing targets do not succeed. */
export const evaluatePartyCheck = (total: number, actors: PartyActor[], check: PartyCheck): PartyCheckResult[] =>
  actors.map((actor) => {
    const target = targetFor(actor, check.source);
    const success = target === null ? null : check.mode === "above" ? total >= target : total <= target;
    return { actorId: actor.id, name: actor.name, target, success };
  });

/** Public card text hides the shared die while showing who can use the rolled result. */
export const partyCheckSummary = (check: PartyCheck, results: PartyCheckResult[]) => {
  const succeeded = results.filter((r) => r.success === true).map((r) => r.name);
  const failed = results.filter((r) => r.success === false).map((r) => r.name);
  const list = (names: string[]) => (names.length ? names.join(", ") : "-");
  return `<p><strong>${escapeHtml(check.label)}</strong></p><p>${game.i18n.localize("OSE.partyCheck.Succeeded")}: ${list(succeeded.map(escapeHtml))}</p><p>${game.i18n.localize("OSE.partyCheck.Failed")}: ${list(failed.map(escapeHtml))}</p>`;
};

/** GM-only card text includes the shared die so the GM can adjudicate retries. */
export const partyCheckGmText = (check: PartyCheck, total: number, results: PartyCheckResult[]) => {
  const rows = results.map((r) => `${escapeHtml(r.name)}: ${r.target ?? "-"}`).join("; ");
  return `<p><strong>${escapeHtml(check.label)}</strong></p><p>${game.i18n.format("OSE.partyCheck.SharedDie", {
    formula: check.formula,
    total: String(total),
  })}</p><p>${rows}</p>`;
};

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );

/** Escape user data before it enters a chat card. */
export const escapeCheckText = escapeHtml;
