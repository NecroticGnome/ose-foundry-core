/**
 * @file A tour of the character sheet from the Quick-Start's "Reading Your Character Sheet".
 * Started from a [label](tour:character-sheet) link or Tour Management.
 */

import type OseActorSheetCharacter from "../actor/character-sheet";
import { buildClassIndex, resolveClass } from "../migration/class-index";
import { type ClassData, planConversion, readSource } from "../migration/plan-conversion";

const JOURNAL = "8AL5OCFE4obrJmO1";
const PAGE = "ZRWdmcqK3T5qhnLJ";
const PREGEN = "r586xGb5YcbgGqCa"; // Varus, the character in the page's sheet pictures
const ID = "character-sheet";

// Section number → the sheet tab and the element it describes.
const TARGETS: Record<number, [string, string]> = {
  1: ["attributes", ".sheet-header .header-details"],
  2: ["notes", ".notes-tab .description"],
  3: ["abilities", ".inventory.abilities"],
  4: ["inventory", "section.inventory.equipment"],
  5: ["attributes", ".resources > .flexrow:first-child"],
  6: ["attributes", ".attributes-tab > .attribute-group:first-child"],
  7: ["attributes", ".attributes-tab > .attribute-group:last-child"],
  8: ["attributes", '.resources ul.attributes:has([data-tooltip="OSE.movement.overland.long"])'],
  9: ["abilities", "ul.exploration"],
  10: ["abilities", ".inventory.character-classes"],
};

interface SheetStep extends foundry.nue.Tour.Step {
  title: string;
  content: string;
  tab: string;
  target: string;
}

/** The numbered sections of the page as tour steps; links and images become plain text. */
export const sheetSteps = (html: string): SheetStep[] =>
  [...html.matchAll(/<h2>(\d+)\. ([^<]+)<\/h2>([\s\S]*?)(?=<h2>|<div class="ose-notice">|$)/g)].flatMap(
    ([, n, title, body]) => {
      const target = TARGETS[Number(n)];
      if (!target) return [];
      const content = (body ?? "")
        .replace(/<img[^>]*>/g, "")
        .replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, "$1")
        .replace(/\[([^\]]+)\]\((?:chance|save|ability):[^)]*\)/g, "$1")
        // Tours show each line as a paragraph.
        .split(/<\/?p>/)
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join("\n");
      return [{ id: `section-${n}`, title: `${n}. ${title}`, content, tab: target[0], target: target[1] }];
    },
  );

/** The system's Quick-Start Adventure. */
const quickStart = async () => {
  const pack = game.packs.get(`${game.system.id}.quickstart`);
  return (await pack?.getDocuments())?.[0] as Adventure.Implementation | undefined;
};

/** The page's HTML: the world's imported copy, else the one in the system's Quick-Start Adventure. */
const pageHtml = async (): Promise<string | undefined> => {
  const imported = game.journal?.get(JOURNAL)?.pages.get(PAGE);
  if (imported) return imported.text.content ?? undefined;
  const journal = Array.from((await quickStart())?.journal ?? []).find((j) => j._id === JOURNAL);
  return journal?.pages.get(PAGE)?.text.content ?? undefined;
};

/** An unsaved copy of the compendium's Varus, with the class item importing him would add. */
const pregen = async () => {
  const source = Array.from((await quickStart())?.actors ?? []).find((a) => a._id === PREGEN);
  if (!source) return null;
  const data = { ...source.toObject(), _id: foundry.utils.randomID() };
  const src = readSource(data.system);
  const match = resolveClass(src.text, await buildClassIndex());
  const plan = planConversion(src, match ? ((await match.load()) as ClassData) : null);
  if (plan.item) data.items.push({ ...plan.item, _id: foundry.utils.randomID() } as Item.Source);
  return new Actor.implementation(data);
};

// Defined on first use: foundry.nue isn't there when tests import this module.
const sheetTour = () =>
  class SheetTour extends foundry.nue.Tour {
    sheet: OseActorSheetCharacter | null = null;

    // The user's character, else the world's Varus, else one they own, else the compendium's.
    get actor() {
      const varus = game.actors?.get(PREGEN);
      return (
        game.user?.character ?? (varus?.isOwner ? varus : game.actors?.find((a) => a.type === "character" && a.isOwner))
      );
    }

    override async start() {
      const actor = this.actor ?? (await pregen());
      const html = await pageHtml();
      if (!actor || !html) return;
      this.config.steps = sheetSteps(html);
      this.sheet = actor.sheet as OseActorSheetCharacter;
      await this.reset();
      return super.start();
    }

    protected override async _preStep() {
      const step = this.currentStep as SheetStep;
      const sheet = this.sheet as OseActorSheetCharacter;
      await sheet.render({ force: true });
      sheet.bringToFront();
      sheet.changeTab(step.tab, "primary");
      step.selector = `#${sheet.id} ${step.target}`;
      await super._preStep();
    }
  };

const tour = () => {
  const key = `${game.system.id}.${ID}`;
  if (!game.tours.get(key)) {
    const SheetTour = sheetTour();
    const config = {
      namespace: game.system.id,
      id: ID,
      title: "OSE.tour.CharacterSheet",
      description: "OSE.tour.CharacterSheetHint",
      display: true,
      steps: [],
    };
    game.tours.register(game.system.id, ID, new SheetTour(config));
  }
  return game.tours.get(key);
};

const LINK = /\[([^\]]+)\]\(tour:([\w-]+)\)/g;

export const registerSheetTour = () => {
  CONFIG.TextEditor.enrichers.push({
    pattern: LINK,
    enricher: (match: RegExpMatchArray) => {
      const a = document.createElement("a");
      a.classList.add("content-link", "ose-tour-link");
      a.dataset.tour = match[2];
      a.innerHTML = '<i class="fa-solid fa-person-hiking" inert></i>';
      a.append(match[1] ?? "");
      return a;
    },
  });
  document.addEventListener("click", (event) => {
    const link = (event.target as HTMLElement | null)?.closest<HTMLElement>("a.ose-tour-link");
    if (!link || link.dataset.tour !== ID) return;
    event.preventDefault();
    tour()?.start();
  });
  Hooks.once("ready", tour);
};
