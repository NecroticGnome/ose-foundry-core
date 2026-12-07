import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onDropFolder, onDropItem } from "../drag-drop";

const setProperty = (obj: Record<string, unknown>, path: string, value: unknown) => {
  const parts = path.split(".");
  let node = obj;
  for (const part of parts.slice(0, -1)) {
    if (!node[part]) node[part] = {};
    node = node[part] as Record<string, unknown>;
  }
  const leaf = parts.at(-1);
  if (leaf) node[leaf] = value;
};

const host = globalThis as unknown as { foundry: { utils?: { setProperty: typeof setProperty } } };

beforeEach(() => {
  host.foundry.utils = { setProperty };
});

afterEach(() => {
  delete host.foundry.utils;
  vi.unstubAllGlobals();
});

const groupEvent = (group: string) => ({
  target: {
    closest: (selector: string) => (selector === "[data-ability-group]" ? { dataset: { abilityGroup: group } } : null),
  },
});

describe("onDropFolder", () => {
  it("creates every item in a compendium folder", async () => {
    const docs = {
      "Compendium.m.p.Item.a": { name: "A", system: {} },
      "Compendium.m.p.Item.b": { name: "B", system: {} },
    };
    vi.stubGlobal("fromUuid", async (uuid: keyof typeof docs) => {
      await Promise.resolve();
      return docs[uuid];
    });
    let created: unknown[] = [];
    const createEmbeddedDocuments = (_type: string, items: unknown[]) => {
      created = [...items];
    };
    const folder = {
      type: "Item",
      contents: Object.keys(docs).map((uuid) => ({ uuid })),
      getSubfolders: () => [],
    };
    await onDropFolder({ actor: { createEmbeddedDocuments } }, null, folder);
    expect(created).toEqual(Object.values(docs));
  });

  it("tags every compendium entry dropped on an ability group", async () => {
    const docs: Record<string, { name: string; type: string; system: Record<string, never> }> = {
      "Compendium.m.p.Item.a": { name: "A", type: "ability", system: {} },
      "Compendium.m.p.Item.b": { name: "B", type: "ability", system: {} },
    };
    vi.stubGlobal("fromUuid", async (uuid: keyof typeof docs) => ({ ...docs[uuid] }));
    let created: Record<string, unknown>[] = [];
    const sheet = {
      actor: { createEmbeddedDocuments: (_t: string, items: Record<string, unknown>[]) => (created = items) },
    };
    const folder = {
      type: "Item",
      contents: Object.keys(docs).map((uuid) => ({ uuid })),
      getSubfolders: () => [],
    };

    await onDropFolder(sheet, groupEvent("class.thief"), folder);

    const grant = { type: "class", key: "thief" };
    expect(created).toEqual([
      { name: "A", type: "ability", system: {}, flags: { ose: { grantedBy: grant } } },
      { name: "B", type: "ability", system: {}, flags: { ose: { grantedBy: grant } } },
    ]);
  });

  it("tags every owned ability in a world folder dropped on an ability group", async () => {
    const owned = (name: string) => ({
      uuid: `Item.${name}`,
      name,
      type: "ability",
      system: {},
      toObject: () => ({ name, type: "ability", system: {} }),
    });
    vi.stubGlobal(
      "fromUuid",
      vi.fn(() => {
        throw new Error("world items must not be resolved from uuid");
      }),
    );
    let created: Record<string, unknown>[] = [];
    const sheet = {
      actor: { createEmbeddedDocuments: (_t: string, items: Record<string, unknown>[]) => (created = items) },
    };
    const folder = {
      type: "Item",
      contents: [owned("A"), owned("B")],
      getSubfolders: () => [],
    };

    await onDropFolder(sheet, groupEvent("class.thief"), folder);

    const grant = { type: "class", key: "thief" };
    expect(created).toEqual([
      { name: "A", type: "ability", system: {}, flags: { ose: { grantedBy: grant } } },
      { name: "B", type: "ability", system: {}, flags: { ose: { grantedBy: grant } } },
    ]);
  });
});

describe("onDropItem ability groups", () => {
  it("overrides a stale grant when a new ability is explicitly dropped on the plain list", async () => {
    const source = {
      id: "a1",
      name: "Pre-tagged",
      type: "ability",
      system: {},
      toObject: () => ({
        id: "a1",
        name: "Pre-tagged",
        type: "ability",
        system: {},
        flags: { ose: { grantedBy: { type: "class", key: "thief" } } },
      }),
    };
    let created: Record<string, unknown>[] = [];
    const sheet = {
      actor: {
        items: new Map(),
        createEmbeddedDocuments: (_t: string, items: Record<string, unknown>[]) => (created = items),
      },
    };

    await onDropItem(sheet, groupEvent("none"), source);

    const flags = (created[0]?.flags ?? {}) as Record<string, Record<string, unknown>>;
    expect(flags.ose).toEqual({
      grantedBy: { type: "class", key: "thief" },
      groupOverride: { type: "none", key: "" },
    });
  });

  it("moves an owned ability with an override flag and keeps its original grant", async () => {
    const flags: Record<string, unknown> = { grantedBy: { type: "class", key: "thief" } };
    const setFlag = vi.fn(async (_scope: string, key: string, value: unknown) => (flags[key] = value));
    const existing = {
      id: "a1",
      type: "ability",
      system: {},
      getFlag: (_scope: string, key: string) => flags[key],
      setFlag,
      toObject: () => ({}),
    };
    const sheet = {
      actor: {
        items: new Map([["a1", existing]]),
        system: { classes: [{ id: "c1", system: { key: "thief" } }], race: null },
      },
    };

    await onDropItem(sheet, groupEvent("none"), existing);

    expect(setFlag).toHaveBeenCalledWith("ose", "groupOverride", { type: "none", key: "" });
    expect(setFlag).not.toHaveBeenCalledWith("ose", "grantedBy", expect.anything());
    expect(flags.grantedBy).toEqual({ type: "class", key: "thief" });
  });
});
