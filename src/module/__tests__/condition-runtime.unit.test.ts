import { describe, expect, it } from "vitest";
import { phasesForChange } from "../condition-runtime";

describe("phasesForChange", () => {
  it("does nothing without a turn or round change", () => {
    expect(phasesForChange({})).toEqual([]);
    expect(phasesForChange({ active: true })).toEqual([]);
  });

  it("processes end and start on a turn change", () => {
    expect(phasesForChange({ turn: 2 })).toEqual(["end", "start"]);
    expect(phasesForChange({ round: 3 })).toEqual(["end", "start"]);
  });
});
