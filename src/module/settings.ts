/**
 * @file Wire up system settings.
 */
import type { ApplyDamageOption, EncumbranceOption } from "./config";

/**
 * Perform setting registration.
 */
const registerSettings = () => {
  game.settings.register(game.system.id, "initiative", {
    name: game.i18n.localize("OSE.Setting.Initiative"),
    hint: game.i18n.localize("OSE.Setting.InitiativeHint"),
    default: "group",
    scope: "world",
    type: String,
    requiresReload: true,
    config: true,
    choices: {
      individual: "OSE.Setting.InitiativeIndividual",
      group: "OSE.Setting.InitiativeGroup",
    },
  });

  game.settings.register(game.system.id, "rerollInitiative", {
    name: game.i18n.localize("OSE.Setting.RerollInitiative"),
    hint: game.i18n.localize("OSE.Setting.RerollInitiativeHint"),
    default: "reset",
    scope: "world",
    type: String,
    config: true,
    choices: {
      keep: "OSE.Setting.InitiativeKeep",
      reset: "OSE.Setting.InitiativeReset",
      reroll: "OSE.Setting.InitiativeReroll",
    },
  });

  game.settings.register(game.system.id, "ascendingAC", {
    name: game.i18n.localize("OSE.Setting.AscendingAC"),
    hint: game.i18n.localize("OSE.Setting.AscendingACHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
  });

  game.settings.register(game.system.id, "morale", {
    name: game.i18n.localize("OSE.Setting.Morale"),
    hint: game.i18n.localize("OSE.Setting.MoraleHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
  });

  game.settings.register(game.system.id, "encumbranceOption", {
    name: game.i18n.localize("OSE.Setting.Encumbrance"),
    hint: game.i18n.localize("OSE.Setting.EncumbranceHint"),
    default: "detailed",
    scope: "world",
    type: String,
    config: true,
    requiresReload: true,
    choices: Object.values(CONFIG.OSE.encumbranceOptions).reduce((obj, enc) => {
      obj[enc.type] = enc.localizedLabel;
      return obj;
    }, {}) as SettingConfig<EncumbranceOption>["choices"],
  });

  game.settings.register(game.system.id, "encumbranceItemStrengthMod", {
    name: game.i18n.localize("OSE.Setting.EncumbranceItemStrengthMod"),
    hint: game.i18n.localize("OSE.Setting.EncumbranceItemStrengthModHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
  });

  game.settings.register(game.system.id, "significantTreasure", {
    name: game.i18n.localize("OSE.Setting.SignificantTreasure"),
    hint: game.i18n.localize("OSE.Setting.SignificantTreasureHint"),
    default: 800,
    scope: "world",
    type: Number,
    config: true,
  });

  game.settings.register(game.system.id, "languages", {
    name: game.i18n.localize("OSE.Setting.Languages"),
    hint: game.i18n.localize("OSE.Setting.LanguagesHint"),
    default: "",
    scope: "world",
    type: String,
    config: true,
  });
  game.settings.register(game.system.id, "applyDamageOption", {
    name: game.i18n.localize("OSE.Setting.applyDamageOption"),
    hint: game.i18n.localize("OSE.Setting.applyDamageOptionHint"),
    default: "selected",
    scope: "world",
    type: String,
    config: true,
    choices: {
      selected: game.i18n.localize("OSE.Setting.damageSelected"),
      targeted: game.i18n.localize("OSE.Setting.damageTarget"),
      originalTarget: game.i18n.localize("OSE.Setting.damageOriginalTarget"),
    },
  });
  game.settings.register(game.system.id, "invertedCtrlBehavior", {
    name: game.i18n.localize("OSE.Setting.InvertedCtrlBehavior"),
    hint: game.i18n.localize("OSE.Setting.InvertedCtrlBehaviorHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
  });
  game.settings.register(game.system.id, "ignoreAttackBonusOnDamageRoll", {
    name: game.i18n.localize("OSE.Setting.ignoreAttackBonusOnDamageRoll"),
    hint: game.i18n.localize("OSE.Setting.ignoreAttackBonusOnDamageRollHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
    requiresReload: true,
  });
  game.settings.register(game.system.id, "hasPromptedDefaultOSETokenRing", {
    default: false,
    scope: "world",
    type: Boolean,
  });
  game.settings.register(game.system.id, "multipleClasses", {
    name: game.i18n.localize("OSE.Setting.MultipleClasses"),
    hint: game.i18n.localize("OSE.Setting.MultipleClassesHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
    requiresReload: true,
  });
  game.settings.register(game.system.id, "advancedHitDice", {
    name: game.i18n.localize("OSE.Setting.AdvancedHitDice"),
    hint: game.i18n.localize("OSE.Setting.AdvancedHitDiceHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
    requiresReload: true,
  });
  game.settings.register(game.system.id, "rerollLowHitDice", {
    name: game.i18n.localize("OSE.Setting.RerollLowHitDice"),
    hint: game.i18n.localize("OSE.Setting.RerollLowHitDiceHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
  });
  game.settings.register(game.system.id, "deathsDoor", {
    name: game.i18n.localize("OSE.Setting.DeathsDoor"),
    hint: game.i18n.localize("OSE.Setting.DeathsDoorHint"),
    default: false,
    scope: "world",
    type: Boolean,
    config: true,
  });
  game.settings.register(game.system.id, "groupAbilities", {
    name: game.i18n.localize("OSE.Setting.GroupAbilities"),
    hint: game.i18n.localize("OSE.Setting.GroupAbilitiesHint"),
    default: true,
    scope: "client",
    type: Boolean,
    config: true,
  });
  game.settings.register(game.system.id, "promptAddClassAbilities", {
    name: game.i18n.localize("OSE.Setting.PromptAddClassAbilities"),
    hint: game.i18n.localize("OSE.Setting.PromptAddClassAbilitiesHint"),
    default: true,
    scope: "world",
    type: Boolean,
    config: true,
  });
  game.settings.register(game.system.id, "effectsTab", {
    name: game.i18n.localize("OSE.Setting.EffectsTab"),
    hint: game.i18n.localize("OSE.Setting.EffectsTabHint"),
    default: true,
    scope: "world",
    type: Boolean,
    config: true,
  });
  game.settings.register(game.system.id, "tweaksMigrated", {
    default: false,
    scope: "world",
    type: Boolean,
    config: false,
  });
  game.settings.register(game.system.id, "spellSlotsRepaired", {
    default: false,
    scope: "world",
    type: Boolean,
    config: false,
  });
  game.settings.register(game.system.id, "welcomeShown", {
    default: false,
    scope: "world",
    type: Boolean,
    config: false,
  });
  game.settings.register(game.system.id, "systemMigrationVersion", {
    default: "",
    scope: "world",
    type: String,
    config: false,
  });
};

declare global {
  namespace ClientSettings {
    // Include OSE settings in addition to foundry default settings
    interface Values {
      "ose.initiative": "individual" | "group";
      "ose.rerollInitiative": "keep" | "reset" | "reroll";
      "ose.ascendingAC": boolean;
      "ose.morale": boolean;
      "ose.encumbranceOption": EncumbranceOption;
      "ose.significantTreasure": number;
      "ose.languages": string;
      "ose.applyDamageOption": ApplyDamageOption;
      "ose.ignoreAttackBonusOnDamageRoll": boolean;
      "ose.multipleClasses": boolean;
      "ose.groupAbilities": boolean;
      "ose.welcomeShown": boolean;
      "ose.promptAddClassAbilities": boolean;
      "ose.effectsTab": boolean;
      "ose.tweaksMigrated": boolean;
      "ose.spellSlotsRepaired": boolean;
      "ose.systemMigrationVersion": string;
    }
  }
}

export default registerSettings;
