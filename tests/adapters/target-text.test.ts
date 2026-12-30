/**
 * Text form of a logical target in the reference control: a typed label reads as a target, and a
 * target of another repository is reported as unverified instead of invalid.
 */
import { describe, expect, it } from "vitest";
import {
  labelOf,
  parseTargetLabel,
  referenceState,
} from "../../src/adapters/obsidian/ui/controls/target-text";

describe("label of a target", () => {
  it.each([
    [{ id: "criteria.set", unit: "check" }, "criteria.set#check"],
    [
      { repository: "obelos", id: "criteria.obelos.claim-checks", unit: "stated-assumptions" },
      "obelos / criteria.obelos.claim-checks#stated-assumptions",
    ],
    [{ id: "criteria.set" }, "criteria.set"],
  ])("writes %j as %s and reads it back", (target, label) => {
    expect(labelOf(target)).toBe(label);
    expect(parseTargetLabel(label)).toEqual(target);
  });

  it.each(["", "   ", "#unit", "obelos / ", "Not An Id#unit", "obelos / id#bad unit"])(
    "reads no target from %j",
    (text) => {
      expect(parseTargetLabel(text)).toBeNull();
    },
  );
});

describe("state of a reference", () => {
  it("reports a target of another repository as unverified", () => {
    const state = referenceState(
      "obelos / a#b",
      [],
      { status: "unverified", repository: "obelos" },
      true,
    );
    expect(state).toEqual({ kind: "unverified", repository: "obelos" });
  });

  it.each([
    ["found", { kind: "resolved" }],
    ["unknown-record", { kind: "invalid" }],
    ["unknown-unit", { kind: "invalid" }],
  ])("reports a target whose destination is %s", (status, expected) => {
    expect(referenceState("a#b", [], { status }, true)).toEqual(expected);
  });

  it("reports a local unit by its presence in the record", () => {
    expect(referenceState("step", ["step"], null, false)).toEqual({ kind: "resolved" });
    expect(referenceState("other", ["step"], null, false)).toEqual({ kind: "invalid" });
    expect(referenceState("", ["step"], null, false)).toEqual({ kind: "empty" });
  });
});
