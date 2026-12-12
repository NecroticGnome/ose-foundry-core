/**
 * @file The welcome screen. Shown once per world to the GM.
 */
import {
  type ContentListing,
  contentConflict,
  isCollapsed,
  mergeListings,
  REMOTE_ASSETS,
  withStatus,
} from "./official-content";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

// [namespace, key] of the quick settings shown.
const SETTINGS: [string, string][] = [
  ["system", "ascendingAC"],
  ["system", "initiative"],
  ["system", "encumbranceOption"],
  ["system", "morale"],
  ["system", "multipleClasses"],
  ["system", "advancedHitDice"],
  ["system", "rerollLowHitDice"],
  ["core", "dynamicTokenRing"],
];

const LINKS = {
  guide: "https://necroticgnome.github.io/ose-foundry-core/",
  rules: "https://oldschoolessentials.necroticgnome.com/srd",
  issues: "https://github.com/NecroticGnome/ose-foundry-core/issues",
  discord: "https://discord.gg/YprM5nq",
};

const ns = (n: string) => (n === "system" ? game.system.id : n);
// fvtt-types only knows registered setting keys.
// biome-ignore lint/suspicious/noExplicitAny: see above
const settings = () => game.settings as any;
const quickStart = () => game.packs.get(`${game.system.id}.quickstart`);

// biome-ignore lint/suspicious/noExplicitAny: Foundry setting config
const settingField = ([n, key]: [string, string]): any => {
  const cfg = settings().settings.get(`${ns(n)}.${key}`);
  if (!cfg) return null;
  const raw = cfg.choices ?? cfg.type?.choices;
  const choices = typeof raw === "function" ? raw() : raw;
  return {
    name: `${n}.${key}`,
    label: game.i18n.localize(cfg.name ?? ""),
    hint: game.i18n.localize(cfg.hint ?? ""),
    value: settings().get(ns(n), key),
    choices: choices
      ? Object.entries(choices).map(([value, label]) => ({ value, label: game.i18n.localize(String(label)) }))
      : null,
    boolean: cfg.type === Boolean,
  };
};

export default class OseWelcomeScreen extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "ose-welcome",
    classes: ["ose", "welcome", "standard-form"],
    tag: "form",
    window: { title: "OSE.welcome.Title", icon: "fa-solid fa-dungeon" },
    position: { width: 720, height: 820, top: 60 },
    form: { handler: OseWelcomeScreen.#onSubmit, submitOnChange: true, closeOnSubmit: false },
    actions: { importQuickStart: OseWelcomeScreen.#importQuickStart, allSettings: OseWelcomeScreen.#allSettings },
  };

  static PARTS = {
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    main: { template: "systems/__SYSTEM_ID__/dist/templates/apps/welcome-main.hbs", scrollable: [""] },
    content: { template: "systems/__SYSTEM_ID__/dist/templates/apps/welcome-content.hbs", scrollable: [""] },
  };

  static TABS = {
    primary: {
      tabs: [
        { id: "main", icon: "fa-solid fa-dungeon" },
        { id: "content", icon: "fa-solid fa-books" },
      ],
      initial: "main",
      labelPrefix: "OSE.welcome.Tab",
    },
  };

  // biome-ignore lint/suspicious/noExplicitAny: render context
  async _preparePartContext(partId: string, base: any, options: any) {
    // biome-ignore lint/suspicious/noExplicitAny: this app's own context fields
    const context: any = await super._preparePartContext(partId, base, options);
    context.tab = context.tabs?.[partId];
    context.gm = game.user?.isGM;
    context.links = LINKS;
    if (partId === "main") {
      context.hero = `systems/${game.system.id}/assets/ose-system.webp`;
      context.fields = SETTINGS.map(settingField).filter(Boolean);
    }
    if (partId === "content") {
      const assets = `systems/${game.system.id}/assets/`;
      // The system's own quick start adventure is the first in the Adventures section.
      const quickStartEntry = quickStart() && {
        id: "quickstart",
        name: game.i18n.localize("OSE.welcome.QuickStart"),
        description: `<p>${game.i18n.localize("OSE.welcome.QuickStartHint")}</p>`,
        img: `${assets}covers/quickstart.webp`,
        quickStart: true,
      };
      context.sections = withStatus(await OseWelcomeScreen.listing(), (id) => game.modules.get(id)).map((s) => {
        const key = `OSE.welcome.Section.${s.key}`;
        return {
          ...s,
          label: game.i18n.has(key) ? game.i18n.localize(key) : s.key,
          hint: game.i18n.has(`${key}Hint`) ? game.i18n.localize(`${key}Hint`) : "",
          collapsed: isCollapsed(s),
          entries: [...(s.key === "Adventures" && quickStartEntry ? [quickStartEntry] : []), ...s.entries].map((e) => ({
            ...e,
            img: e.img ?? `${assets}ose-system-thumbnail.webp`,
            description: foundry.utils.cleanHTML(e.description),
          })),
        };
      });
    }
    return context;
  }

  // Warn as soon as a second Core Rules module is ticked.
  async _onRender(context: unknown, options: unknown) {
    // biome-ignore lint/suspicious/noExplicitAny: ApplicationV2 internals
    await (super._onRender as any)(context, options);
    const core = this.element.querySelector('[data-section="Core"]');
    core?.addEventListener("change", () => {
      const boxes = [...core.querySelectorAll<HTMLInputElement>('input[name^="modules."]')];
      const enabled = Object.fromEntries(boxes.map((b) => [b.name, b.checked]));
      if (contentConflict(Object.keys(enabled), enabled))
        ui.notifications?.warn("OSE.welcome.ContentConflict", { localize: true });
    });
  }

  async _preClose(options: unknown) {
    // biome-ignore lint/suspicious/noExplicitAny: ApplicationV2 internals
    await (super._preClose as any)(options);
    if (game.user?.isGM) await this.submit();
  }

  // Track if a setting that needs a reload has changed since the screen opened.
  #reload = false;

  // Settings save as they change; module choices and any reload wait for the screen to close.
  static async #onSubmit(
    this: OseWelcomeScreen,
    event: Event,
    _form: HTMLFormElement,
    formData: { object: Record<string, unknown> },
  ) {
    if (!game.user?.isGM) return;
    const { modules = {}, ...values } = foundry.utils.expandObject(formData.object) as {
      modules?: Record<string, boolean>;
      [n: string]: unknown;
    };
    for (const [n, entries] of Object.entries(values)) {
      for (const [key, value] of Object.entries(entries as Record<string, unknown>)) {
        if (value === settings().get(ns(n), key)) continue;
        await settings().set(ns(n), key, value);
        this.#reload ||= !!settings().settings.get(`${ns(n)}.${key}`)?.requiresReload;
      }
    }
    if (event?.type === "change") return;
    let reload = this.#reload;
    const toggled = Object.entries(modules).filter(([id, on]) => on !== (game.modules.get(id)?.active === true));
    if (toggled.length) {
      const config = { ...settings().get("core", "moduleConfiguration"), ...Object.fromEntries(toggled) };
      await settings().set("core", "moduleConfiguration", config);
      reload = true;
    }
    const enabled = Object.fromEntries(game.modules.contents.map((m) => [m.id, modules[m.id] ?? m.active]));
    const coreIds = (await OseWelcomeScreen.listing()).find((s) => s.key === "Core")?.entries.map((e) => e.id) ?? [];
    if (contentConflict(coreIds, enabled)) ui.notifications?.warn("OSE.welcome.ContentConflict", { localize: true });
    // biome-ignore lint/suspicious/noExplicitAny: not in fvtt-types
    if (reload) (foundry.applications.settings.SettingsConfig as any).reloadConfirm({ world: true });
  }

  static #listing?: Promise<ReturnType<typeof mergeListings>>;

  /** The merged module list (fetched once, skipped when offline or after 2 seconds). */
  static listing() {
    OseWelcomeScreen.#listing ??= (async () => {
      const assets = `systems/${game.system.id}/assets/`;
      const local: ContentListing = await fetch(`${assets}official-content.json`).then((r) => r.json());
      const remote: ContentListing | undefined = await fetch(`${REMOTE_ASSETS}official-content.json`, {
        signal: AbortSignal.timeout(2000),
      })
        .then((r) => (r.ok ? r.json() : undefined))
        .catch(() => undefined);
      return mergeListings(local, remote, assets, REMOTE_ASSETS);
    })();
    return OseWelcomeScreen.#listing;
  }

  static async #importQuickStart() {
    const [adventure] = (await quickStart()?.getDocuments()) ?? [];
    // biome-ignore lint/suspicious/noExplicitAny: an Adventure's importer sheet
    (adventure?.sheet as any)?.render({ force: true });
  }

  static #allSettings() {
    settings().sheet.render({ force: true });
  }

  /** On a world's first launch, show the screen to the GM and wait until it's closed. */
  static async presentOnce() {
    if (!game.user?.isGM || settings().get(game.system.id, "welcomeShown")) return false;
    const app = new OseWelcomeScreen();
    const closed = new Promise<void>((resolve) => app.addEventListener("close", () => resolve()));
    await app.render({ force: true });
    await closed;
    await settings().set(game.system.id, "welcomeShown", true);
    // The ring setting is on this screen, so the separate ring prompt isn't needed.
    await settings().set(game.system.id, "hasPromptedDefaultOSETokenRing", true);
    return true;
  }
}
