/**
 * @file Dialog and chat layer for a group check where each player rolls their own die.
 */
import {
  type ActorCheck,
  abilityChoices,
  type CheckSourceType,
  checkForActor,
  type PartyCheckActor,
  parsePartyCheck,
  partyCheckCard,
  partyCheckInstruction,
} from "./party-check";

/** Prompt the GM for a check. The die is derived later from the chosen source on each actor. */
export const promptPartyCheck = async (actors: PartyCheckActor[]) => {
  const html = (value: string) => foundry.utils.escapeHTML(value);
  const localize = (key: string) => game.i18n.localize(key);
  const option = (type: CheckSourceType, key: string, label: string) =>
    `<option value="${html(`${type}:${encodeURIComponent(key)}`)}">${html(label)}</option>`;
  const group = (label: string, options: string) =>
    options ? `<optgroup label="${html(label)}">${options}</optgroup>` : "";

  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: "OSE.partyCheck.Title" },
    content: `
      <div class="form-group"><label>${localize("OSE.partyCheck.Label")}</label>
        <input name="label" type="text" value="${html(localize("OSE.partyCheck.DefaultLabel"))}" autofocus /></div>
      <div class="form-group"><label>${localize("OSE.partyCheck.Target")}</label>
        <select name="source">
          ${group(
            localize("OSE.partyCheck.Exploration"),
            Object.entries(CONFIG.OSE.exploration_skills)
              .map(([key, label]) => option("exploration", key, localize(label)))
              .join(""),
          )}
          ${group(
            localize("OSE.partyCheck.Ability"),
            Object.entries(CONFIG.OSE.scores)
              .map(([key, label]) => option("score", key, localize(label)))
              .join(""),
          )}
          ${group(
            localize("OSE.partyCheck.Save"),
            Object.entries(CONFIG.OSE.saves_long)
              .map(([key, label]) => option("save", key, localize(label)))
              .join(""),
          )}
          ${group(
            localize("OSE.partyCheck.AbilityItem"),
            abilityChoices(actors)
              .map((name) => option("ability", name, name))
              .join(""),
          )}
        </select></div>`,
    ok: {
      callback: (_event: Event, button: HTMLButtonElement) =>
        Object.fromEntries(new FormData(button.form ?? undefined)),
    },
    rejectClose: false,
  } as Parameters<typeof foundry.applications.api.DialogV2.prompt>[0]).catch(() => null);
  return parsePartyCheck(result);
};

/** Actor owners, plus the GM, get their own die and target. Nobody gets a shared result. */
const checkRecipients = (actor: PartyCheckActor): string[] => {
  const ownership = actor.ownership ?? {};
  return Array.from(game.users ?? [])
    .filter((user) => user.isGM || (ownership[user.id] ?? ownership.default ?? 0) >= 3)
    .map((user) => user.id);
};

/** Announce the check publicly, then whisper each actor's own die and target to its owner. */
export const rollPartyCheck = async (actors: PartyCheckActor[]) => {
  const check = await promptPartyCheck(actors);
  if (!check) return null;

  await ChatMessage.create({
    content: partyCheckCard(check),
    speaker: ChatMessage.getSpeaker({ alias: "OSE" }),
  });

  const checks: { actor: PartyCheckActor; own: ActorCheck }[] = [];
  for (const actor of actors) {
    const own = checkForActor(actor, check.source);
    if (own) checks.push({ actor, own });
  }
  for (const { actor, own } of checks) {
    const whisper = checkRecipients(actor);
    if (!whisper.length) continue;
    await ChatMessage.create({
      content: partyCheckInstruction(check, own),
      speaker: ChatMessage.getSpeaker({ alias: actor.name }),
      whisper,
    });
  }
  return { check, rolls: checks.map(({ own }) => own) };
};
