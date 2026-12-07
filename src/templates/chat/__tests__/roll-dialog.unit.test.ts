import fs from "node:fs";
import Handlebars from "handlebars";
import { describe, expect, it } from "vitest";

const template = fs.readFileSync("src/templates/chat/roll-dialog.html", "utf8");

// Foundry supplies these helpers at render time; stub only the ones this template uses.
const hbs = Handlebars.create();
hbs.registerHelper("localize", (key: string) => key);
hbs.registerHelper("selectOptions", () => "");

const render = (data: unknown) =>
  hbs.compile(template)({
    formula: "1d20",
    data,
    rollMode: "publicroll",
    rollModes: {},
  });

describe("roll dialog template", () => {
  it("renders the details line from data.details", () => {
    const html = render({ details: "Save vs. Poison" });
    expect(html).toContain('<div class="roll-details">');
    expect(html).toContain("Save vs. Poison");
  });

  it("omits the details line when no details are given", () => {
    expect(render({})).not.toContain('class="roll-details"');
  });
});
