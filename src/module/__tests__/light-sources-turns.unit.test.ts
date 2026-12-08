import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { advanceLightSources } from "../light-sources-runtime";
import { createDungeonTurnWatcher } from "../light-sources-turns";

const setting = { key: "osr-helper.turnData" };
const turnData = (total: number, travelTotal = 2) => ({
  dungeon: { total },
  travel: { total: travelTotal },
});

const watcher = (
  options: { active?: boolean; gm?: boolean; party?: unknown[]; advance?: (actor: unknown) => Promise<unknown> } = {},
) => {
  const advance = options.advance ?? vi.fn(async () => undefined);
  const instance = createDungeonTurnWatcher({
    isModuleActive: () => options.active ?? true,
    isActiveGM: () => options.gm ?? true,
    getParty: () => (options.party ?? []) as never,
    advance: advance as never,
  });
  return { instance, advance };
};

describe("dungeon turn watcher", () => {
  it("advances one turn for every party actor when the dungeon counter rises by one", async () => {
    const actor = {};
    const { instance, advance } = watcher({ party: [actor] });
    instance.resync(turnData(4));

    const delta = await instance.onUpdateSetting(setting, turnData(5));

    expect(delta).toBe(1);
    expect(advance).toHaveBeenCalledTimes(1);
    expect(advance).toHaveBeenCalledWith(actor);
  });

  it("advances N turns for a forward delta of N", async () => {
    const { instance, advance } = watcher({ party: [{}] });
    instance.resync(turnData(4));

    const delta = await instance.onUpdateSetting(setting, turnData(6));

    expect(delta).toBe(2);
    expect(advance).toHaveBeenCalledTimes(2);
  });

  it("does nothing for travel-only or manual world-time changes", async () => {
    const { instance, advance } = watcher({ party: [{}] });
    instance.resync(turnData(4, 2));

    await instance.onUpdateSetting(setting, turnData(4, 3));
    await instance.onUpdateSetting({ key: "osr-helper.lastTick" }, turnData(5, 3));

    expect(advance).not.toHaveBeenCalled();
  });

  it("does nothing when OSR Helper is absent or inactive", async () => {
    const { instance, advance } = watcher({ active: false, party: [{}] });
    instance.resync(turnData(4));

    const delta = await instance.onUpdateSetting(setting, turnData(5));

    expect(delta).toBe(0);
    expect(advance).not.toHaveBeenCalled();
  });

  it("does not catch up to an existing counter on initialization", async () => {
    const { instance, advance } = watcher({ party: [{}] });

    instance.resync(turnData(9));
    const delta = await instance.onUpdateSetting(setting, turnData(9));

    expect(delta).toBe(0);
    expect(advance).not.toHaveBeenCalled();
  });

  it("does nothing when the current user is not the active GM", async () => {
    const { instance, advance } = watcher({ gm: false, party: [{}] });
    instance.resync(turnData(4));

    const delta = await instance.onUpdateSetting(setting, turnData(5));

    expect(delta).toBe(0);
    expect(advance).not.toHaveBeenCalled();
  });

  it("resyncs on reset and does not advance from a stale baseline", async () => {
    const { instance, advance } = watcher({ party: [{}] });
    instance.resync(turnData(10));

    expect(await instance.onUpdateSetting(setting, turnData(0))).toBe(0);
    expect(advance).not.toHaveBeenCalled();
    expect(await instance.onUpdateSetting(setting, turnData(1))).toBe(1);
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it("resyncs on a missing counter and does not advance on the next valid value", async () => {
    const { instance, advance } = watcher({ party: [{}] });
    instance.resync(turnData(4));

    expect(await instance.onUpdateSetting(setting, { dungeon: {} })).toBe(0);
    expect(await instance.onUpdateSetting(setting, turnData(5))).toBe(0);
    expect(advance).not.toHaveBeenCalled();
  });

  it("advances every light on one party actor through the existing item updater", async () => {
    const torch = {
      id: "torch",
      system: { light: { active: true, turns: 6, remaining: 4, radius: 30 } },
      update: vi.fn(async () => undefined),
    };
    const lantern = {
      id: "lantern",
      system: { light: { active: true, turns: 24, remaining: 8, radius: 30 } },
      update: vi.fn(async () => undefined),
    };
    const { instance } = watcher({
      party: [{ items: [torch, lantern] }],
      advance: advanceLightSources as never,
    });
    instance.resync(turnData(4));

    const delta = await instance.onUpdateSetting(setting, turnData(5));

    expect(delta).toBe(1);
    expect(torch.update).toHaveBeenCalledTimes(1);
    expect(torch.update).toHaveBeenCalledWith({
      _id: "torch",
      "system.light": { active: true, turns: 6, remaining: 3, radius: 30 },
    });
    expect(lantern.update).toHaveBeenCalledTimes(1);
    expect(lantern.update).toHaveBeenCalledWith({
      _id: "lantern",
      "system.light": { active: true, turns: 24, remaining: 7, radius: 30 },
    });
  });

  it("is wired to updateSetting and resynced on ready in ose.js", () => {
    const source = readFileSync(new URL("../../ose.js", import.meta.url), "utf8");
    expect(source).toContain('Hooks.on("updateSetting", dungeonTurnWatcher.onUpdateSetting)');
    expect(source).toContain('dungeonTurnWatcher.resync(await game.settings.get("osr-helper", "turnData"))');
  });
});
