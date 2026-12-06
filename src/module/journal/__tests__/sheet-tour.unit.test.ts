import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sheetSteps } from "../sheet-tour";

describe("sheetSteps", () => {
  const html =
    '<p>Intro.</p><h2>1. Name and Class</h2><p>Your name.</p><img src="x.webp">' +
    "<h2>4. Equipment</h2><p>See @UUID[.abc]{Adventuring Gear} and [Strength](ability:str).</p>" +
    '<div class="ose-notice"><h2>Updating Your Character</h2><p>Pencil.</p></div>';

  it("makes a step per numbered section, on its tab", () => {
    expect(sheetSteps(html).map((s) => [s.id, s.title, s.tab])).toEqual([
      ["section-1", "1. Name and Class", "attributes"],
      ["section-4", "4. Equipment", "inventory"],
    ]);
  });

  it("drops images and keeps link labels as text", () => {
    const [first, second] = sheetSteps(html);
    expect(first?.content).toBe("Your name.");
    expect(second?.content).toBe("See Adventuring Gear and Strength.");
  });

  it("puts each paragraph on its own line", () => {
    const [step] = sheetSteps("<h2>6. Ability Scores</h2><p>One.</p>\n<p><strong>Two:</strong> 2.</p>");
    expect(step?.content).toBe("One.\n<strong>Two:</strong> 2.");
  });
});

describe("character-sheet tour targets", () => {
  const sectionClasses = (tab: string) => (tab.match(/<section[^>]*class="([^"]*)"/)?.[1] ?? "").split(/\s+/);

  const tabPartial = (name: string) =>
    readFileSync(new URL(`../../../templates/actors/partials/${name}`, import.meta.url), "utf8");

  it("points the equipment step at exactly one sheet section", () => {
    const [step] = sheetSteps("<h2>4. Equipment</h2><p>Gear.</p>");
    const wanted = step?.target.split(".").slice(1) ?? [];
    const tabs = ["character-spells-tab.html", "character-inventory-tab.html"].map(tabPartial);
    const matches = tabs.filter((tab) => wanted.every((name) => sectionClasses(tab).includes(name)));
    expect(matches).toHaveLength(1);
  });
});
