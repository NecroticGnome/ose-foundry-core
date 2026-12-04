/**
 * @file Converts the system's compendium packs between LevelDB (src/packs/<name>) and their YAML source
 * (src/packs/_source/<name>).
 *
 * - `npm run packs:unpack [pack]` - LevelDB → YAML (after editing a pack in Foundry).
 * - `npm run packs:pack [pack]` - YAML → LevelDB (after editing the YAML).
 */
import fs from "node:fs";
import path from "node:path";
import { compilePack, extractPack } from "@foundryvtt/foundryvtt-cli";

const SRC = "src/packs/_source";
const [action, only] = process.argv.slice(2);

/** Clean the entry so the YAML only changes when the content does. */
function cleanPackEntry(data, { ownership = 0 } = {}) {
  if (data.ownership) data.ownership = { default: ownership };
  delete data.flags?.importSource;
  delete data.flags?.exportSource;
  if (data._stats?.lastModifiedBy) data._stats.lastModifiedBy = null;
  for (const [key, value] of Object.entries(data.flags ?? {})) {
    if (value && typeof value === "object" && !Object.keys(value).length) delete data.flags[key];
  }
  for (const effect of data.effects ?? []) cleanPackEntry(effect);
  for (const item of data.items ?? []) cleanPackEntry(item);
  for (const page of data.pages ?? []) cleanPackEntry(page, { ownership: -1 });
}

// system.json paths point at dist/; the LevelDB lives in src/.
const packs = JSON.parse(fs.readFileSync("system.json", "utf8"))
  .packs.filter((p) => !only || p.name === only)
  .map((p) => ({ name: p.name, db: p.path.replace(/^dist\//, "src/"), yaml: path.join(SRC, p.name) }));

for (const { name, db, yaml } of packs) {
  if (action === "unpack") {
    console.log(`Extracting ${name}: ${db} → ${yaml}`);
    fs.rmSync(yaml, { recursive: true, force: true });
    await extractPack(db, yaml, {
      yaml: true,
      clean: true,
      folders: true,
      expandAdventures: true,
      omitVolatile: true,
      transformEntry: cleanPackEntry,
    });
  } else if (action === "pack") {
    console.log(`Compiling ${name}: ${yaml} → ${db}`);
    fs.rmSync(db, { recursive: true, force: true });
    await compilePack(yaml, db, { recursive: true, yaml: true, transformEntry: cleanPackEntry });
    for (const f of fs.readdirSync(db)) if (f === "LOCK" || f.startsWith("LOG")) fs.rmSync(path.join(db, f));
  } else {
    console.error("Usage: node tools/packs.mjs pack|unpack [pack]");
    process.exit(1);
  }
}
