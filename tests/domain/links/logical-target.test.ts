import { describe, expect, it } from "vitest";
import { readLogicalTarget } from "../../../src/domain";

describe("readLogicalTarget", () => {
  it("reads a target naming a record, with its repository and its unit when given", () => {
    expect(readLogicalTarget({ id: "quest.a" })).toEqual({
      repository: null,
      id: "quest.a",
      unit: null,
    });
    expect(readLogicalTarget({ repository: "lab", id: "quest.a", unit: "step-1" })).toEqual({
      repository: "lab",
      id: "quest.a",
      unit: "step-1",
    });
  });

  it("reads no target from a value naming no record by its identifier", () => {
    expect(readLogicalTarget("quest.a")).toBeNull();
    expect(readLogicalTarget(["quest.a"])).toBeNull();
    expect(readLogicalTarget({ repository: "lab" })).toBeNull();
    expect(readLogicalTarget({ id: "quest.a", field: "task" })).toBeNull();
    expect(readLogicalTarget({ id: 3 })).toBeNull();
    expect(readLogicalTarget({ id: "quest.a", unit: null })).toBeNull();
  });
});
