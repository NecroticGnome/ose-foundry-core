/**
 * @file Dialog and chat layer for a shared party check.
 */
import {
  evaluatePartyCheck,
  type PartyActor,
  parsePartyCheck,
  partyCheckGmText,
  partyCheckSummary,
} from "./party-check";

/** Prompt the GM for a shared check. Returns null when cancelled or invalid. */
export const promptPartyCheck = async () => {
  const html = (value: string) => foundry.utils.escapeHTML(value);
  const localize = (key: string) => game.i18n.localize(key);
  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: "OSE.partyCheck.Title" },
    content: `
      <div class="form-group"><label>${localize("OSE.partyCheck.Label")}</label>
        <input name="label" type="text" value="${html(localize("OSE.partyCheck.DefaultLabel"))}" autofocus /></div>
      <div class="form-group"><label>${localize("OSE.partyCheck.Formula")}</label>
        <select name="formula"><option value="1d6">1d6</option><option value="1d20">1d20</option></select></div>
      <div class="form-group"><label>${localize("OSE.partyCheck.Target")}</label>
        <select name="source">
          <optgroup label="${html(localize("OSE.partyCheck.Exploration"))}">${Object.entries(
            CONFIG.OSE.exploration_skills,
          )
            .map(([key, label]) => `<option value="exploration:${html(key)}">${html(localize(label))}</option>`)
            .join("")}</optgroup>
          <optgroup label="${html(localize("OSE.partyCheck.Ability"))}">${Object.entries(CONFIG.OSE.scores)
            .map(([key, label]) => `<option value="score:${html(key)}">${html(localize(label))}</option>`)
            .join("")}</optgroup>
          <optgroup label="${html(localize("OSE.partyCheck.Save"))}">${Object.entries(CONFIG.OSE.saves_long)
            .map(([key, label]) => `<option value="save:${html(key)}">${html(localize(label))}</option>`)
            .join("")}</optgroup>
        </select></div>`,
    ok: {
      callback: (_event: Event, button: HTMLButtonElement) =>
        Object.fromEntries(new FormData(button.form ?? undefined)),
    },
    rejectClose: false,
  } as Parameters<typeof foundry.applications.api.DialogV2.prompt>[0]).catch(() => null);
  return parsePartyCheck(result);
};

/** Roll once, apply the result to every actor, and post a private GM die plus a public outcome card. */
export const rollPartyCheck = async (actors: PartyActor[]) => {
  const check = await promptPartyCheck();
  if (!check) return null;
  const roll = await new Roll(check.formula).evaluate();
  const total = Number(roll.total);
  const results = evaluatePartyCheck(total, actors, check);
  await ChatMessage.create({
    content: partyCheckSummary(check, results),
    speaker: ChatMessage.getSpeaker({ alias: "OSE" }),
  });
  await ChatMessage.create({
    content: partyCheckGmText(check, total, results),
    speaker: ChatMessage.getSpeaker({ alias: "OSE" }),
    blind: true,
    whisper: ChatMessage.getWhisperRecipients("GM"),
  });
  return { check, total, results };
};
