import { afterEach, describe, expect, it, vi } from "vitest";
import { onDropFolder } from "../drag-drop";

afterEach(() => vi.unstubAllGlobals());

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
});
