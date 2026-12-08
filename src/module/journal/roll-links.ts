/**
 * @file Roll links in rich text, for example:
 *   [label](chance:2)
 *   [label](chance:1/3)
 *   [label](save:death)
 *   [label](ability:str)
 */
import type { EditorView } from "prosemirror-view";
import type OseActor from "../actor/entity";
import { type ExplorationSkill, OSE } from "../config";
import skipRollDialogCheck from "../helpers-behaviour";
import Dice from "../helpers-dice";

// biome-ignore lint/suspicious/noExplicitAny: the JS dice helper's options are inferred too narrowly
const OseDice = Dice as any;

type Kind = "chance" | "save" | "ability" | "skill";

export interface RollLink {
  label: string;
  kind: Kind;
  key: string;
  die: number;
}

const SAVE_ALIASES: Record<string, string> = {
  poison: "death",
  wands: "wand",
  petrify: "paralysis",
  petrification: "paralysis",
  spells: "spell",
  rods: "spell",
  staves: "spell",
};
const SAVES = ["death", "wand", "paralysis", "breath", "spell", ...Object.keys(SAVE_ALIASES)];
const ABILITIES = ["str", "int", "wis", "dex", "con", "cha"];
const SKILLS = Object.keys(OSE.exploration_skills);

const LINK = new RegExp(
  `\\[([^\\]]+)\\]\\((chance:\\d+(?:/\\d+)?|save:(?:${SAVES.join("|")})|ability:(?:${ABILITIES.join("|")})|skill:(?:${SKILLS.join("|")}))\\)`,
  "g",
);

const read = (label: string, ref: string): RollLink | null => {
  const [kind, rest = ""] = ref.split(":") as [Kind, string];
  const [key = "", die] = rest.split("/");
  const value = Number(die ?? 6);
  if (kind === "chance" && !(value >= 2 && Number(key) >= 1 && Number(key) <= value)) return null;
  return { label, kind, key: SAVE_ALIASES[key] ?? key, die: value };
};

/** The roll links in a piece of text. */
export const parseRollLinks = (text: string): RollLink[] =>
  [...text.matchAll(LINK)].map((m) => read(m[1] ?? "", m[2] ?? "")).filter((link): link is RollLink => link !== null);

/** The text of a roll link; square brackets can't appear in its label. */
export const rollLink = (kind: Kind, key: string, label: string) =>
  `[${label.replace(/[[\]]/g, "").trim()}](${kind}:${key})`;

/** A target-in-die chance link, labelled from OSE.roll.chanceLabel unless given a label. */
export const chanceLink = (target: number, die: number, label = "") =>
  rollLink(
    "chance",
    die === 6 ? `${target}` : `${target}/${die}`,
    label || game.i18n.format("OSE.roll.chanceLabel", { target: String(target), die: String(die) }),
  );

const enrich = (match: RegExpMatchArray) => {
  const link = read(match[1] ?? "", match[2] ?? "");
  if (!link) return null;
  const { label, kind, key, die } = link;
  const a = document.createElement("a");
  // content-link for automatic styling.
  a.classList.add("content-link", "ose-roll-link");
  Object.assign(a.dataset, { kind, key, die: String(die) });
  const icon = kind === "chance" ? `fa-dice-d${[4, 6, 8, 10, 12, 20].includes(die) ? die : 6}` : "fa-dice-d20";
  a.innerHTML = `<i class="fa-solid ${icon}" inert></i>`;
  a.append(label);
  return a;
};

const rollChance = (target: number, die: number, label: string, event: MouseEvent) => {
  const actor = canvas?.tokens?.controlled[0]?.actor;
  return OseDice.Roll({
    parts: [`1d${die}`],
    data: { roll: { type: "below", target } },
    skipDialog: skipRollDialogCheck(event),
    speaker: ChatMessage.getSpeaker(actor ? { actor } : {}),
    flavor: label,
    title: label,
  });
};

/** Actors that can roll a link's kind. Ability and exploration-skill checks only roll for characters. */
export const actorsForLink = (kind: string | undefined, actors: OseActor[]): OseActor[] =>
  actors.filter(
    (actor) => (kind !== "ability" && kind !== "skill") || (actor as { type?: string }).type === "character",
  );

const onClick = (event: MouseEvent) => {
  const link = (event.target as HTMLElement | null)?.closest<HTMLElement>("a.ose-roll-link");
  if (!link) return;
  event.preventDefault();
  const { kind, key = "", die } = link.dataset;
  if (kind === "chance") {
    rollChance(Number(key), Number(die) || 6, link.textContent ?? "", event);
    return;
  }
  // The selected tokens, or the user's own character.
  const tokens = canvas?.tokens?.controlled.map((t) => t.actor) ?? [];
  const selected = (tokens.length ? tokens : [game.user?.character]).filter(Boolean) as OseActor[];
  if (!selected.length) {
    ui.notifications?.warn("OSE.error.noTokenControlled", { localize: true });
    return;
  }
  const actors = actorsForLink(kind, selected);
  if (!actors.length) {
    ui.notifications?.warn("OSE.error.noActorForRoll", { localize: true });
    return;
  }
  for (const actor of actors) {
    if (kind === "save") actor.rollSave(key, { event });
    else if (kind === "skill") actor.rollExploration(key as ExplorationSkill, { event });
    else actor.rollCheck(key, { event });
  }
};

type Menu = foundry.prosemirror.ProseMirrorMenu;
type Entry = foundry.prosemirror.ProseMirrorDropDown.Entry;
type DropDowns = Record<string, foundry.prosemirror.ProseMirrorDropDown.Config>;

const insert = (view: EditorView, text: (label: string) => string) => {
  if (view.isDestroyed) return;
  const { state } = view;
  const { from, to } = state.selection;
  view.dispatch(state.tr.insertText(text(state.doc.textBetween(from, to, " ").trim()), from, to));
  view.focus();
};

const promptChance = async (view: EditorView) => {
  const loc = (k: string) => game.i18n.localize(k);
  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: "OSE.editor.Chance" },
    content: `
      <div class="form-group"><label>${loc("OSE.items.RollTarget")}</label>
        <input type="number" name="target" value="2" min="1" step="1" autofocus></div>
      <div class="form-group"><label>${loc("OSE.editor.Die")}</label>
        <input type="number" name="die" value="6" min="2" step="1"></div>`,
    ok: {
      callback: (_event: Event, button: HTMLButtonElement) =>
        Object.fromEntries(new FormData(button.form ?? undefined)),
    },
    rejectClose: false,
  }).catch(() => null);
  if (!result) return;
  const die = Math.max(2, Number.parseInt(String(result.die), 10) || 6);
  const target = Math.min(die, Math.max(1, Number.parseInt(String(result.target), 10) || 1));
  insert(view, (label) => chanceLink(target, die, label));
};

const noticeEntry = (menu: Menu): Entry | null => {
  const node = menu.schema.nodes.div;
  if (!node) return null;
  const attrs = { classes: "ose-notice" };
  const { lift, wrapIn } = foundry.prosemirror.commands;
  return {
    action: "ose-notice",
    title: "OSE.editor.Notice",
    priority: 1,
    node,
    attrs,
    cmd: (state, dispatch) =>
      state.selection.$from.hasAncestor(node, attrs) ? lift(state, dispatch) : wrapIn(node, attrs)(state, dispatch),
  };
};

const addEditorMenu = (menu: Menu, config: DropDowns) => {
  // Foundry's Format -> Block menu.
  const notice = noticeEntry(menu);
  if (notice) config.format?.entries.find((e) => e.action === "block")?.children?.push(notice);
  const loc = (k: string) => game.i18n.localize(k);
  const links = (kind: Kind, names: Record<string, string>, defaultLabel: (name: string) => string): Entry[] =>
    Object.entries(names).map(([key, name]) => ({
      action: `ose-${kind}-${key}`,
      title: loc(name),
      cmd: (_state, _dispatch, view) => {
        insert(view, (label) => rollLink(kind, key, label || defaultLabel(loc(name))));
        return true;
      },
    }));
  config.ose = {
    title: "OSE",
    cssClass: "ose-roll-links",
    icon: `<i class="fa-solid fa-dice-d6" data-tooltip="${loc("OSE.editor.Menu")}"></i>`,
    entries: [
      {
        action: "ose-chance",
        title: loc("OSE.editor.Chance"),
        cmd: (_state, _dispatch, view) => {
          promptChance(view);
          return true;
        },
      },
      {
        action: "ose-saves",
        title: loc("OSE.category.saves"),
        children: links("save", OSE.saves_long, (save) => game.i18n.format("OSE.roll.save", { save })),
      },
      {
        action: "ose-checks",
        title: loc("OSE.editor.Checks"),
        children: links("ability", OSE.scores, (attribute) => game.i18n.format("OSE.roll.attribute", { attribute })),
      },
      {
        action: "ose-skills",
        title: loc("OSE.editor.Skills"),
        children: links("skill", OSE.exploration_skills, (exploration) =>
          game.i18n.format("OSE.roll.exploration", { exploration }),
        ),
      },
    ],
  };
};

export const registerRollLinks = () => {
  CONFIG.TextEditor.enrichers.push({ pattern: LINK, enricher: enrich });
  document.addEventListener("click", onClick);
  Hooks.on("getProseMirrorMenuDropDowns" as never, addEditorMenu as never);
};
