import { describe, expect, it, vi } from "vitest";
import { syncItemLight } from "../light-sources-runtime";

const litItem = (grid: { units: string }, isOwner = true) => {
  const document = { parent: { grid }, update: vi.fn(async (_data: unknown) => undefined) };
  const token = { isOwner, document };
  const item = {
    id: "torch",
    system: { light: { active: true, turns: 6, remaining: 4, radius: 30 } },
    parent: { getActiveTokens: () => [token] },
    update: vi.fn(async () => undefined),
  };
  return { item, document };
};

describe("syncItemLight", () => {
  it("applies nested light changes to owned token documents", async () => {
    const { item, document } = litItem({ units: "ft" });

    await syncItemLight(item, { system: { light: { active: true } } });

    expect(document.update).toHaveBeenCalledWith({ light: { dim: 30, bright: 0 } });
  });

  it("applies dotted light changes", async () => {
    const { item, document } = litItem({ units: "ft" });

    await syncItemLight(item, { "system.light.radius": 30 });

    expect(document.update).toHaveBeenCalledWith({ light: { dim: 30, bright: 0 } });
  });

  it("ignores changes outside the light source", async () => {
    const { item, document } = litItem({ units: "ft" });

    await syncItemLight(item, { system: { cost: 1 } });

    expect(document.update).not.toHaveBeenCalled();
  });

  it("converts feet to the scene's display unit without using grid distance", async () => {
    const { item, document } = litItem({ units: "m" });

    await syncItemLight(item, { system: { light: { radius: 30 } } });

    const [call] = document.update.mock.calls;
    if (!call) throw new Error("token document was not updated");
    const update = call[0] as { light: { dim: number } };
    expect(update.light.dim).toBeCloseTo(30 / 3.280839895, 5);
  });

  it("skips tokens the user does not own", async () => {
    const { item, document } = litItem({ units: "ft" }, false);

    const updates = await syncItemLight(item, { system: { light: { active: true } } });

    expect(document.update).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
  });
});
