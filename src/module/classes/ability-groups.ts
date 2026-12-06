/**
 * @file Which class or race an ability is listed under on the character sheet.
 */
import type { Grant } from "./granted";
import { toKey } from "./matching";

// A grant of this type keeps the ability in the plain list.
export const NO_GROUP = "none";

export interface GroupedAbility {
  grantedBy?: Grant;
  // Where the user explicitly listed the ability; provenance stays in grantedBy.
  groupOverride?: Grant;
  classKey?: string;
  requirements: string;
}

// Its display group, then its class table link, then a class or race its requirements specify.
export const abilityOwner = <T extends Grant>(ability: GroupedAbility, owners: T[]): T | null => {
  const { classKey } = ability;
  const grant = ability.groupOverride ?? ability.grantedBy;
  if (grant?.type === NO_GROUP) return null;
  const find = (type: string, key?: string) => owners.find((o) => o.type === type && o.key === key);
  const named = (ability.requirements ?? "").split(",").map(toKey).filter(Boolean);
  const byName = (type: string) => owners.find((o) => o.type === type && named.includes(o.key));
  return (
    (grant && find(grant.type, grant.key)) ||
    (classKey && find("class", classKey)) ||
    byName("class") ||
    byName("race") ||
    null
  );
};

interface FlaggedItem {
  id: string;
  system: { key?: string; requirements?: string };
  getFlag(scope: string, key: string): unknown;
}

// The character's classes, then its race.
export const groupOwners = (actor: { system: { classes?: FlaggedItem[]; race?: FlaggedItem | null } }) => [
  ...(actor.system.classes ?? []).map((c) => ({ type: "class", key: c.system.key ?? "", id: c.id })),
  ...(actor.system.race ? [{ type: "race", key: actor.system.race.system.key ?? "", id: actor.system.race.id }] : []),
];

export const groupedAbility = (item: FlaggedItem, scope: string): GroupedAbility => ({
  grantedBy: item.getFlag(scope, "grantedBy") as Grant | undefined,
  groupOverride: item.getFlag(scope, "groupOverride") as Grant | undefined,
  classKey: (item.getFlag(scope, "classTarget") as { classKey?: string } | undefined)?.classKey,
  requirements: item.system.requirements ?? "",
});

// The data-ability-group value for where an ability is listed.
export const groupKey = (owner: Grant | null) => (owner ? `${owner.type}.${owner.key}` : NO_GROUP);

// The grant a data-ability-group value stands for.
export const grantFor = (key: string): Grant => {
  const [type = NO_GROUP, ...rest] = key.split(".");
  return { type, key: rest.join(".") };
};
