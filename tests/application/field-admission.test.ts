import { describe, expect, it } from "vitest";
import { ValidationService } from "../../src/application";
import { buildFormModel, fieldChain, type JsonValue, type YamlPath } from "../../src/domain";
import { AjvSchemaValidator, YamlDocumentParser } from "../../src/infrastructure";
import { schemaSet } from "../support/schemas";

const parser = new YamlDocumentParser();
const service = new ValidationService(new AjvSchemaValidator());

/** Whether the schema admits a value in the field at `path` under the record `text`. */
function admits(schema: JsonValue, text: string, path: YamlPath): boolean {
  const schemas = schemaSet({ "s.json": schema });
  const tree = parser.parse(text);
  const model = buildFormModel(schemas, tree, text);
  const field = fieldChain(model.root, path)?.at(-1);
  if (field === undefined) throw new Error(`The model holds no field at ${path.join(".")}.`);
  return service.validate(schemas, model, tree).admission.admits(field);
}

const PROPERTIES = {
  status: { enum: ["open", "confirmed"] },
  findings: { type: "array", minItems: 2, items: { type: "string", pattern: "^f" } },
  reason: { type: "string", pattern: "^because" },
};
const CONFIRMED = { required: ["status"], properties: { status: { const: "confirmed" } } };
const WITHOUT_FINDINGS = { properties: { findings: false } };

/** Exclusions of `findings` while `status` differs from `confirmed`, by the place of `false`. */
const PLACES: Readonly<Record<string, JsonValue>> = {
  "the branch else": { if: CONFIRMED, else: WITHOUT_FINDINGS },
  "the branch then": { if: { not: CONFIRMED }, then: WITHOUT_FINDINGS },
  "a subschema of allOf": { allOf: [{ if: CONFIRMED, else: WITHOUT_FINDINGS }] },
  "an allOf inside the branch": { if: CONFIRMED, else: { allOf: [WITHOUT_FINDINGS] } },
  "a reference of the branch": {
    $defs: { excluded: WITHOUT_FINDINGS },
    if: CONFIRMED,
    else: { $ref: "#/$defs/excluded" },
  },
  "a reference of the field": {
    $defs: { nothing: false },
    if: CONFIRMED,
    else: { properties: { findings: { $ref: "#/$defs/nothing" } } },
  },
  "a reference of the whole condition": {
    $defs: { rule: { if: CONFIRMED, else: WITHOUT_FINDINGS } },
    $ref: "#/$defs/rule",
  },
  "the keys outside a closed branch": {
    if: CONFIRMED,
    else: { properties: { status: true, reason: true }, additionalProperties: false },
  },
};

describe("exclusion of an absent field by a condition", () => {
  for (const [place, keywords] of Object.entries(PLACES)) {
    const record = { type: "object", properties: PROPERTIES, ...(keywords as object) };
    const defs = (keywords as Record<string, JsonValue>)["$defs"];
    const nested = {
      type: "object",
      ...(defs === undefined ? {} : { $defs: defs }),
      properties: { group: record, concerns: { type: "array", items: record } },
    };

    it(`follows the record at the root, through ${place}`, () => {
      expect(admits(record, "status: open\n", ["findings"])).toBe(false);
      expect(admits(record, "status: confirmed\n", ["findings"])).toBe(true);
      expect(admits(record, "status: open\n", ["reason"])).toBe(true);
    });

    it(`follows a nested group and each item of a sequence, through ${place}`, () => {
      const text =
        "group: {status: open}\nconcerns:\n  - {status: confirmed}\n  - {status: open}\n";
      expect(admits(nested, text, ["group", "findings"])).toBe(false);
      expect(admits(nested, text, ["group", "reason"])).toBe(true);
      expect(admits(nested, text, ["concerns", 0, "findings"])).toBe(true);
      expect(admits(nested, text, ["concerns", 1, "findings"])).toBe(false);
    });
  }

  it("omits a field excluded beside the properties, through allOf or a reference", () => {
    const schemas = schemaSet({
      "s.json": {
        $defs: { nothing: false },
        type: "object",
        properties: { a: false, b: { type: "string" }, c: { $ref: "#/$defs/nothing" } },
        allOf: [{ properties: { b: false } }],
      },
    });
    const { root } = buildFormModel(schemas, parser.parse(""), "");
    expect("children" in root && root.children).toEqual([]);
  });

  it("reads the fields of an absent group and of the next item as their first commit writes them", () => {
    const record = {
      type: "object",
      properties: PROPERTIES,
      allOf: [{ if: CONFIRMED, else: WITHOUT_FINDINGS }],
    };
    const nested = {
      type: "object",
      properties: { group: record, concerns: { type: "array", items: record } },
    };
    expect(admits(nested, "", ["group", "findings"])).toBe(false);
    expect(admits(nested, "", ["group", "reason"])).toBe(true);
    expect(admits(nested, "concerns: [{status: confirmed}]\n", ["concerns", 1, "findings"])).toBe(
      false,
    );
    expect(admits(nested, "concerns: [null]\n", ["concerns", 0, "findings"])).toBe(false);
  });

  it("extends the exclusion of a group to the fields inside it", () => {
    const schema = {
      type: "object",
      properties: {
        status: { type: "string" },
        group: { type: "object", properties: { note: { type: "string" } } },
      },
      if: CONFIRMED,
      else: { properties: { group: false } },
    };
    expect(admits(schema, "status: open\n", ["group", "note"])).toBe(false);
    expect(admits(schema, "status: confirmed\n", ["group", "note"])).toBe(true);
  });
});

describe("reading of the condition", () => {
  it("counts an unfilled value as an absent key", () => {
    const schema = {
      type: "object",
      "x-unfilled": ["open"],
      properties: { waiver: { type: "string" }, findings: { type: "string" } },
      if: { required: ["waiver"] },
      then: WITHOUT_FINDINGS,
    };
    expect(admits(schema, "waiver: open\n", ["findings"])).toBe(true);
    expect(admits(schema, "waiver:\n", ["findings"])).toBe(true);
    expect(admits(schema, "waiver: granted\n", ["findings"])).toBe(false);
  });

  it("reads the items of a sibling array", () => {
    const holds = (stance: string): JsonValue => ({
      contains: { required: ["stance"], properties: { stance: { const: stance } } },
    });
    const schema = {
      type: "object",
      properties: {
        reasons: {
          type: "array",
          items: { type: "object", properties: { stance: { enum: ["for", "against"] } } },
        },
        weighing: { type: "string" },
      },
      if: {
        required: ["reasons"],
        properties: { reasons: { allOf: [holds("for"), holds("against")] } },
      },
      else: { properties: { weighing: false } },
    };
    expect(admits(schema, "reasons: [{stance: for}]\n", ["weighing"])).toBe(false);
    expect(admits(schema, "reasons: [{stance: for}, {stance: against}]\n", ["weighing"])).toBe(
      true,
    );
  });

  it("reads the presence of a sibling, and keeps both fields while neither is filled", () => {
    const schema = {
      type: "object",
      properties: PROPERTIES,
      if: { required: ["findings"] },
      then: { properties: { reason: false } },
    };
    expect(admits(schema, "status: open\n", ["findings"])).toBe(true);
    expect(admits(schema, "status: open\n", ["reason"])).toBe(true);
    expect(admits(schema, "findings: [f1, f2]\n", ["reason"])).toBe(false);
    expect(admits(schema, "reason: because\n", ["findings"])).toBe(true);
  });

  it("follows the keyword dependentSchemas as the validator does", () => {
    const schema = {
      type: "object",
      properties: PROPERTIES,
      dependentSchemas: { findings: { properties: { reason: false } } },
    };
    expect(admits(schema, "", ["reason"])).toBe(true);
    expect(admits(schema, "findings: [f1, f2]\n", ["reason"])).toBe(false);
  });
});

describe("constraints that exclude no field", () => {
  it("keeps a field whose constraints an added value may fail", () => {
    const schema = {
      type: "object",
      properties: {
        ...PROPERTIES,
        code: { const: "x1" },
        group: { type: "object", required: ["a"] },
      },
      if: { required: ["status"] },
      then: {
        required: ["reason"],
        properties: { reason: { minLength: 400 }, findings: { minItems: 9 }, code: { not: {} } },
      },
    };
    for (const key of ["findings", "reason", "code", "group"]) {
      expect(admits(schema, "status: open\n", [key])).toBe(true);
    }
  });

  it("keeps each key when only their combination or a particular value is forbidden", () => {
    const properties = { a: { type: "string" }, b: { type: "string" } };
    for (const not of [
      { required: ["a", "b"] },
      { required: ["a"], properties: { a: { const: "bad" } } },
      { allOf: [{ required: ["a"] }, { required: ["b"] }] },
    ]) {
      const schema = { type: "object", properties, not };
      expect(admits(schema, "", ["a"])).toBe(true);
      expect(admits(schema, "", ["b"])).toBe(true);
    }
  });

  it("keeps a field whose admission depends on its own value", () => {
    const byType = {
      type: "object",
      properties: { note: {} },
      if: { properties: { note: { type: "boolean" } } },
      else: { properties: { note: false } },
    };
    expect(admits(byType, "", ["note"])).toBe(true);
    const byOption = {
      type: "object",
      properties: { level: { enum: ["low", "high"] } },
      if: { properties: { level: { const: "high" } } },
      else: { properties: { level: false } },
    };
    expect(admits(byOption, "", ["level"])).toBe(true);
  });

  it("keeps a field that one alternative of a oneOf or an anyOf excludes", () => {
    for (const keyword of ["oneOf", "anyOf"]) {
      const schema = {
        type: "object",
        properties: { a: { type: "string" }, b: { type: "string" } },
        [keyword]: [
          { required: ["a"], properties: { b: false } },
          { required: ["b"], properties: { a: false } },
        ],
      };
      expect(admits(schema, "", ["a"])).toBe(true);
      expect(admits(schema, "", ["b"])).toBe(true);
      expect(admits(schema, "a: x\n", ["b"])).toBe(true);
    }
  });

  it("keeps every field of a schema that the validator refuses", () => {
    const schema = {
      type: "object",
      properties: { ...PROPERTIES, bad: { type: "string", pattern: "(" } },
      if: CONFIRMED,
      else: WITHOUT_FINDINGS,
    };
    expect(admits(schema, "status: open\n", ["findings"])).toBe(true);
  });
});
