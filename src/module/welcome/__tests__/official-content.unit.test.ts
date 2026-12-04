import { describe, expect, it } from "vitest";
import { type ContentListing, contentConflict, isCollapsed, mergeListings, withStatus } from "../official-content";

const local: ContentListing = {
  Core: { a: { name: "A", description: "", img: "covers/a.webp" }, b: { name: "B", description: "" } },
};

describe("mergeListings", () => {
  const remote: ContentListing = {
    Core: { a: { name: "Renamed", description: "" }, c: { name: "C", description: "", img: "covers/c.webp" } },
    Zines: { z: { name: "Z", description: "" } },
  };
  const merged = mergeListings(local, remote, "local/", "remote/");

  it("keeps local entries and their local art", () =>
    expect(merged[0]?.entries[0]).toMatchObject({ id: "a", name: "A", img: "local/covers/a.webp" }));
  it("adds remote-only entries and sections with remote art", () => {
    expect(merged[0]?.entries.map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(merged[0]?.entries[2]?.img).toBe("remote/covers/c.webp");
    expect(merged[1]).toMatchObject({ key: "Zines", entries: [{ id: "z" }] });
  });
  it("leaves entries without art without an image", () => expect(merged[0]?.entries[1]?.img).toBeUndefined());
  it("copes with no remote listing", () => expect(mergeListings(local, undefined, "", "")).toHaveLength(1));
});

describe("withStatus", () => {
  const sections = withStatus(mergeListings(local, undefined, "", ""), (id) =>
    id === "a" ? { active: true } : undefined,
  );
  it("marks installed modules and whether they're enabled", () =>
    expect(sections[0]?.entries[0]).toMatchObject({ installed: true, enabled: true }));
  it("marks missing modules as not installed", () =>
    expect(sections[0]?.entries[1]).toMatchObject({ installed: false, enabled: false }));
});

describe("contentConflict", () => {
  const core = ["a", "b", "c"];
  it("is true when more than one Core Rules module is enabled", () =>
    expect(contentConflict(core, { a: true, c: true })).toBe(true));
  it("is false for one, or none", () => {
    expect(contentConflict(core, { a: true, b: false, other: true })).toBe(false);
    expect(contentConflict(core, {})).toBe(false);
  });
});

describe("isCollapsed", () => {
  const core = (enabled: boolean[]) => ({ key: "Core", entries: enabled.map((e) => ({ enabled: e })) });
  it("collapses Core Rules once one of them is enabled", () => expect(isCollapsed(core([false, true]))).toBe(true));
  it("keeps Core Rules open until one is", () => expect(isCollapsed(core([false, false]))).toBe(false));
  it("never collapses other sections", () =>
    expect(isCollapsed({ key: "Adventures", entries: [{ enabled: true }] })).toBe(false));
});
