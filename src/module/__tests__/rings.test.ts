/**
 * @file Contains tests for the OSE token ring default.
 */
// eslint-disable-next-line import/no-cycle
import type { QuenchMethods } from "../../e2e";
import { initializeTokenRing, OSE_RING, saveDefaultTokenRing } from "../rings";

export const key = "ose.rings";
export const options = { displayName: "OSE: Token Ring" };

export default ({ describe, it, expect, beforeEach, afterEach }: QuenchMethods) => {
  const id = () => game.system.id;
  const ring = () => game.settings.settings.get("core.dynamicTokenRing");
  const stored = () => game.settings.storage.get("world").getSetting("core.dynamicTokenRing");
  const config = { addConfig: () => {} } as unknown as foundry.canvas.tokens.TokenRingConfig;
  let saved: { welcome: boolean; prompted: boolean; def: string; value?: string };

  beforeEach(() => {
    saved = {
      welcome: game.settings.get(id(), "welcomeShown"),
      prompted: game.settings.get(id(), "hasPromptedDefaultOSETokenRing"),
      def: ring().default,
      value: stored()?.value,
    };
    ring().default = "coreSteel";
  });

  afterEach(async () => {
    await game.settings.set(id(), "welcomeShown", saved.welcome);
    await game.settings.set(id(), "hasPromptedDefaultOSETokenRing", saved.prompted);
    ring().default = saved.def;
    if (saved.value === undefined) await stored()?.delete();
    else await game.settings.set("core", "dynamicTokenRing", saved.value);
  });

  const asNewWorld = async () => {
    await game.settings.set(id(), "welcomeShown", false);
    await game.settings.set(id(), "hasPromptedDefaultOSETokenRing", false);
  };

  describe("initializeTokenRing", () => {
    it("defaults a new world to the OSE ring", async () => {
      await asNewWorld();
      initializeTokenRing(config);
      expect(ring().default).equal(OSE_RING);
    });

    it("leaves a world that has seen the welcome screen alone", async () => {
      await asNewWorld();
      await game.settings.set(id(), "welcomeShown", true);
      initializeTokenRing(config);
      expect(ring().default).equal("coreSteel");
    });

    it("leaves a world that was asked about the ring alone", async () => {
      await asNewWorld();
      await game.settings.set(id(), "hasPromptedDefaultOSETokenRing", true);
      initializeTokenRing(config);
      expect(ring().default).equal("coreSteel");
    });
  });

  describe("saveDefaultTokenRing", () => {
    it("saves a new world's ring so it outlasts the welcome screen", async () => {
      await stored()?.delete();
      await asNewWorld();
      initializeTokenRing(config);
      await saveDefaultTokenRing();
      expect(stored()?.value).equal(OSE_RING);
      expect(game.settings.get(id(), "hasPromptedDefaultOSETokenRing")).is.true;
    });

    it("keeps a ring the world already chose", async () => {
      await game.settings.set("core", "dynamicTokenRing", "coreSteel");
      await asNewWorld();
      initializeTokenRing(config);
      await saveDefaultTokenRing();
      expect(stored()?.value).equal("coreSteel");
    });
  });
};
