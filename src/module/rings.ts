import OSE from "./config";

export const OSE_RING = "ose-default-black-white";

// Whether this load made the OSE ring the default.
let defaulted = false;

// Neither the welcome screen nor the old ring prompt has run.
const isNewWorld = () =>
  !game.settings.get(game.system.id, "welcomeShown") &&
  !game.settings.get(game.system.id, "hasPromptedDefaultOSETokenRing");

/**
 * Adds the OSE dynamic token ring, and makes it the default for new worlds.
 * @param {foundry.canvas.tokens.TokenRingConfig} config - The TokenRingConfig to modify
 */
export function initializeTokenRing(config: foundry.canvas.tokens.TokenRingConfig) {
  config.addConfig(
    OSE_RING,
    new foundry.canvas.placeables.tokens.DynamicRingData({
      label: "OSE.rings.BlackWhite",
      spritesheet: `${OSE.assetsPath}/rings/black-white.json`,
    }),
  );
  defaulted = isNewWorld();
  // Set before Foundry applies the ring, so no reload is needed.
  if (defaulted) game.settings.settings.get("core.dynamicTokenRing").default = OSE_RING;
}

/** Saves a new world's ring, so it stays once the world is no longer new. */
export async function saveDefaultTokenRing() {
  if (!defaulted || !game.user?.isGM) return;
  await game.settings.set("core", "dynamicTokenRing", game.settings.get("core", "dynamicTokenRing"));
  await game.settings.set(game.system.id, "hasPromptedDefaultOSETokenRing", true);
}
