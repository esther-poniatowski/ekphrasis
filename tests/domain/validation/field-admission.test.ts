import { describe, expect, it } from "vitest";
import {
  buildFormModel,
  FieldAdmission,
  fieldChain,
  issue,
  UnfilledValues,
  type Field,
  type Issue,
  type JsonValue,
  type YamlPath,
} from "../../../src/domain";
import { schemaSet } from "../../support/schemas";

const SCHEMAS = schemaSet({
  "s.json": {
    type: "object",
    properties: {
      level: { enum: ["low", "high"], examples: ["mid"] },
      rows: {
        type: "array",
        items: { type: "object", properties: { group: { properties: { note: {} } } } },
      },
    },
  },
});
const MODEL = buildFormModel(SCHEMAS, { kind: "mapping", entries: [], range: null } as never, "");

function fieldAt(path: YamlPath): Field {
  const field = fieldChain(MODEL.root, path)?.at(-1);
  if (field === undefined) throw new Error(`The model holds no field at ${path.join(".")}.`);
  return field;
}

/** Admission over `instance`, whose check records each value given and answers `issues`. */
function admission(instance: JsonValue, issues: (value: JsonValue) => readonly Issue[]) {
  const checked: JsonValue[] = [];
  const check = (value: JsonValue): readonly Issue[] => {
    checked.push(value);
    return issues(value);
  };
  return { checked, admission: new FieldAdmission(instance, new UnfilledValues(["low"]), check) };
}

const NOTE: YamlPath = ["rows", 0, "group", "note"];

describe("admission of an absent field", () => {
  it("adds the value with its missing parents, and leaves the instance unchanged", () => {
    const instance = { other: 1 };
    const { checked, admission: read } = admission(instance, () => []);
    expect(read.admits(fieldAt(NOTE))).toBe(true);
    expect(checked).toEqual([{ other: 1, rows: [{ group: { note: "text" } }] }]);
    expect(instance).toEqual({ other: 1 });
  });

  it("stops at the first admitted value, and answers each field once", () => {
    const { checked, admission: read } = admission({}, () => []);
    read.admits(fieldAt(["level"]));
    read.admits(fieldAt(["level"]));
    expect(checked).toEqual([{ level: "high" }]);
  });

  it("excludes the field only when every value is rejected, no unfilled value being tried", () => {
    const rejected = issue(["level"], "false schema", "");
    const { checked, admission: read } = admission({}, () => [rejected]);
    expect(read.admits(fieldAt(["level"]))).toBe(false);
    expect(checked).toEqual(["high", "mid", "text", 0, true, [], {}].map((level) => ({ level })));
    const partial = admission({}, (value) =>
      (value as { level: JsonValue }).level === 0 ? [] : [rejected],
    );
    expect(partial.admission.admits(fieldAt(["level"]))).toBe(true);
  });

  it("reads the rejections of the field and of its ancestors, and no other issue", () => {
    const answer = (item: Issue): boolean =>
      admission({}, () => [item]).admission.admits(fieldAt(NOTE));
    expect(answer(issue(NOTE, "false schema", ""))).toBe(false);
    expect(answer(issue(["rows", 0, "group"], "additionalProperties", ""))).toBe(false);
    expect(answer(issue(["rows", 1, "group"], "false schema", ""))).toBe(true);
    expect(answer(issue([...NOTE, "inner"], "false schema", ""))).toBe(true);
    for (const keyword of ["type", "pattern", "required", "not", "unevaluatedProperties"]) {
      expect(answer(issue(NOTE, keyword, ""))).toBe(true);
    }
  });
});
