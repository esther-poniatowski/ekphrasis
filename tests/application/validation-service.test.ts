import { describe, expect, it } from "vitest";
import {
  ValidationService,
  type InstanceValidator,
  type SchemaValidator,
  type ValidationReport,
} from "../../src/application";
import { buildFormModel, type JsonValue, type SchemaSet } from "../../src/domain";
import { AjvSchemaValidator, YamlDocumentParser } from "../../src/infrastructure";
import { schemaSet } from "../support/schemas";

const parser = new YamlDocumentParser();
const service = new ValidationService(new AjvSchemaValidator());

function validate(schema: JsonValue, text: string, validation = service): ValidationReport {
  const schemas = schemaSet({ "s.json": schema });
  const tree = parser.parse(text);
  return validation.validate(schemas, buildFormModel(schemas, tree, text), tree);
}

function located(report: ValidationReport): [string, string, boolean][] {
  return report.issues.map(({ id, checker, missing }) => [id, checker, missing]);
}

const SCHEMA: JsonValue = {
  type: "object",
  "x-unfilled": ["open"],
  required: ["status", "count"],
  properties: {
    status: { enum: ["drafted", "settled"] },
    count: { type: "integer", minimum: 1 },
    note: { type: "string" },
    task: {
      type: "object",
      properties: { aim: { enum: ["prediction", "explanation"] }, tolerance: { type: "number" } },
      if: { required: ["aim"], properties: { aim: { const: "prediction" } } },
      then: { required: ["tolerance"] },
    },
  },
};

describe("order of checks", () => {
  it("reports an unfilled required field as missing, and no other error on it", () => {
    expect(located(validate(SCHEMA, "status: open\ncount: 0\nnote: open\n"))).toEqual([
      ["status", "required", true],
      ["count", "minimum", false],
    ]);
  });

  it("raises no issue on an optional unfilled field, absent or null", () => {
    expect(validate(SCHEMA, "status: drafted\ncount: 1\nnote:\ntask: open\n").issues).toEqual([]);
  });

  it("reports a field required by a condition at the field itself", () => {
    expect(
      located(validate(SCHEMA, "status: drafted\ncount: 1\ntask: {aim: prediction}\n")),
    ).toEqual([["task.tolerance", "required", true]]);
    expect(
      located(
        validate(SCHEMA, "status: drafted\ncount: 1\ntask: {aim: prediction, tolerance: open}\n"),
      ),
    ).toEqual([["task.tolerance", "required", true]]);
    expect(validate(SCHEMA, "status: drafted\ncount: 1\ntask: {aim: open}\n").issues).toEqual([]);
  });

  it("reports each required field of an empty instance as missing", () => {
    expect(located(validate(SCHEMA, ""))).toEqual([
      ["status", "required", true],
      ["count", "required", true],
    ]);
    expect(located(validate({ type: "string" }, ""))).toEqual([["", "required", true]]);
  });

  it("runs the rules last, and drops a missing field that the standard keywords already report", () => {
    const schema = {
      ...(SCHEMA as object),
      "x-rules": [
        { check: "required-when", field: "count", when: { field: "status", filled: true } },
        { check: "required-when", field: "note", when: { field: "status", equals: "drafted" } },
      ],
    };
    expect(located(validate(schema, "status: drafted\n"))).toEqual([
      ["count", "required", true],
      ["note", "required-when", true],
    ]);
  });
});

describe("defects of the schema", () => {
  it("reports a schema refused by the validator, and still runs the rules", () => {
    const report = validate(
      {
        type: "object",
        properties: {
          id: { type: "string", pattern: "(", "x-rules": [{ check: "word-count", max: 1 }] },
        },
      },
      "id: two words\n",
    );
    expect(report.schemaIssues).toEqual([
      {
        path: "",
        message: expect.stringContaining(
          "The validator could not compile the schema: Invalid regular expression",
        ) as string,
      },
    ]);
    expect(located(report)).toEqual([["id", "word-count", false]]);
  });

  it("reports the malformed rule declarations", () => {
    const report = validate({ type: "object", "x-rules": [{ check: "spell" }] }, "a: 1\n");
    expect(report.schemaIssues).toEqual([
      { path: "", message: "The rule `spell` names no checker known to ekphrasis." },
    ]);
  });

  it("recognizes a registered external checker without running it as a built-in rule", () => {
    const validation = new ValidationService(
      new AjvSchemaValidator(),
      undefined,
      () => new Set(["project-check"]),
    );
    const report = validate(
      { type: "object", "x-rules": [{ check: "project-check", projectArgument: true }] },
      "a: 1\n",
      validation,
    );

    expect(report.issues).toEqual([]);
    expect(report.schemaIssues).toEqual([]);
  });

  it("reports a required property without a field, and an unfilled value admitted by a field", () => {
    const schema: JsonValue = {
      type: "object",
      required: ["ghost"],
      "x-unfilled": ["open"],
      properties: { status: { enum: ["drafted", "open"] } },
    };
    for (const text of ["status: drafted\n", ""]) {
      expect(validate(schema, text).schemaIssues.map(({ path }) => path)).toEqual([
        "ghost",
        "status",
      ]);
    }
  });

  it("reports a keyword `x-identifier` designating no declared field, at the root", () => {
    const schema: JsonValue = {
      type: "object",
      "x-identifier": "identity.id",
      properties: { id: { type: "string" } },
    };
    expect(validate(schema, "id: a\n").schemaIssues).toEqual([
      {
        path: "",
        message:
          "The schema `s.json` declares an invalid identifier at `/x-identifier`: x-identifier identity.id names no property of its schema.",
      },
    ]);
    expect(validate({ ...schema, "x-identifier": "id" }, "id: a\n").schemaIssues).toEqual([]);
  });

  it("admits as `x-identifier` a dotted path of property names only", () => {
    const schema: JsonValue = {
      type: "object",
      "x-identifier": '["id"]',
      properties: { id: { type: "string" } },
    };
    expect(validate(schema, "id: a\n").schemaIssues).toEqual([
      {
        path: "",
        message:
          'The schema `s.json` declares an invalid identifier at `/x-identifier`: x-identifier "[\\"id\\"]" is not a dotted path of property names, such as about.id.',
      },
    ]);
  });

  describe("form schema warnings", () => {
    const text = { type: "string" };
    const closed = { type: "object", additionalProperties: false, properties: { id: text } };
    const rows = (items: JsonValue, key: string) => ({
      type: "array",
      items,
      "x-rules": [{ check: "unique-by", key }],
    });

    it("locates an impossible item key even when the sequence is empty", () => {
      const schema = { type: "object", properties: { rows: rows(closed, "idd") } };
      for (const source of ["rows: []", "rows: [{id: a}, {id: a}]"]) {
        const report = validate(schema, source);
        expect(report.issues).toEqual([]);
        expect(report.schemaIssues).toEqual([
          { path: "rows", message: expect.stringMatching(/unique-by.*key.*idd/) as string },
        ]);
      }
    });

    it("follows references, compositions, alternatives and open mappings from the rule site", () => {
      const schema = {
        type: "object",
        $defs: { row: closed },
        properties: {
          composed: rows({ allOf: [{ $ref: "#/$defs/row" }] }, "id"),
          alternative: rows({ oneOf: [closed, { type: "string" }] }, "id"),
          union: rows({ anyOf: [closed, { type: "number" }] }, "id"),
          impossible: rows({ anyOf: [closed, { type: "number" }] }, "other"),
          open: rows({ type: "object" }, "other"),
          pattern: rows(
            { type: "object", patternProperties: { "^x": closed }, additionalProperties: false },
            "x1.id",
          ),
          dynamic: rows({ type: "object", additionalProperties: closed }, "item.id"),
          missing: rows({ type: "object", additionalProperties: closed }, "item.idd"),
          scalar: rows(closed, "id.name"),
        },
      };
      expect(validate(schema, "{}").schemaIssues.map(({ path }) => path)).toEqual([
        "impossible",
        "missing",
        "scalar",
      ]);
    });

    it("checks paths relative to their group and leaves malformed paths to the rule parser", () => {
      const schema = {
        type: "object",
        properties: {
          group: {
            ...closed,
            "x-rules": [
              { check: "compare", left: "id", right: "other", operator: "=" },
              { check: "required-when", field: "id", when: { field: "absent", filled: true } },
            ],
          },
          rows: rows(closed, "id..bad"),
        },
      };
      const { schemaIssues } = validate(schema, "group: {id: a}\nrows: [{id: a}]");
      expect(schemaIssues.map(({ message }) => message)).toEqual([
        expect.stringMatching(/compare.*right.*other/),
        expect.stringMatching(/required-when.*when.field.*absent/),
        expect.stringContaining("id..bad"),
      ]);
    });

    it("checks recognized kinds and the placement of presentation keywords", () => {
      const schema = {
        type: "object",
        properties: {
          code: { ...text, "x-kind": "records" },
          layout: { ...text, "x-list-layout": "expanded" },
          folded: { ...text, "x-collapsed": false },
          aligned: { ...text, "x-align": "left" },
          role: { ...text, "x-tree-role": "label" },
          formula: { type: ["string", "null"], "x-kind": "latex", "x-align": "left" },
          list: { type: "array", items: text, "x-list-layout": "expanded" },
          table: {
            type: "array",
            items: { type: "object", properties: { cell: { ...text, "x-align": "left" } } },
          },
          tree: {
            type: "array",
            "x-kind": "tree",
            items: { type: "object", properties: { name: { ...text, "x-tree-role": "label" } } },
          },
          local: { ...text, "x-local": "project" },
        },
      };
      expect(validate(schema, "{}").schemaIssues.map(({ path }) => path)).toEqual([
        "code",
        "layout",
        "folded",
        "aligned",
        "role",
      ]);
    });

    it("resolves checklist paths from the containing group, record or selected row", () => {
      const rule = {
        check: "choices-from",
        reference: "selected",
        candidates: "catalog[*].id",
        sources: [{ key: "catalog[*].id", values: "names[*]" }],
      };
      const schema = {
        type: "object",
        additionalProperties: false,
        properties: {
          catalog: {
            type: "array",
            items: {
              ...closed,
              properties: { id: text, names: { type: "array", items: text } },
            },
          },
          selection: {
            ...closed,
            properties: {
              selected: text,
              good: { type: "array", "x-rules": [rule] },
              pool: { type: "array", "x-rules": [{ ...rule, within: "catalog[*].names" }] },
              invalidPool: { type: "array", "x-rules": [{ ...rule, within: "catalog[*].other" }] },
              bad: { type: "array", "x-rules": [{ ...rule, reference: "selected_id" }] },
              linked: {
                type: "array",
                "x-rules": [
                  {
                    ...rule,
                    linked: [{ path: "catalog", contract: "test:catalog@1" }],
                    candidates: "remote[*].id",
                  },
                ],
              },
            },
          },
        },
      };
      expect(validate(schema, "{}").schemaIssues.map(({ path }) => path)).toEqual([
        "selection.invalidPool",
        "selection.bad",
      ]);
    });

    it("checks a shared column at each use, including outside a table", () => {
      const cell = { $ref: "#/$defs/cell" };
      const schema = {
        type: "object",
        $defs: { cell: { ...text, "x-align": "left" } },
        properties: {
          rows: { type: "array", items: { type: "object", properties: { cell } } },
          standalone: cell,
        },
      };
      expect(validate(schema, "{}").schemaIssues.map(({ path }) => path)).toEqual(["standalone"]);
    });

    it("checks a selector against its numbered fallback and reports blank titles once", () => {
      const schema = {
        type: "object",
        title: " ",
        properties: {
          selector: {
            type: "object",
            oneOf: [
              { title: "Alternative 2", properties: { first: text } },
              { properties: { second: text } },
            ],
          },
          checklist: {
            type: "array",
            uniqueItems: true,
            items: { oneOf: [{ const: "a", title: " " }, { const: "b" }] },
          },
        },
      };
      expect(validate(schema, "{}").schemaIssues.map(({ path }) => path)).toEqual([
        "",
        "selector",
        "checklist",
      ]);
    });

    it("checks visible sibling labels, including the fallback from a key", () => {
      const schema = {
        type: "object",
        properties: {
          _schema: { ...text, title: "version" },
          version: { ...text, title: "version" },
          hidden: false,
          blank: { ...text, title: "  " },
          item_id: text,
          "item-id": text,
          first: { ...text, title: "Name" },
          second: { ...text, title: "Name" },
          nested: { type: "object", properties: { name: { ...text, title: "Name" } } },
        },
      };
      expect(validate(schema, "{}").schemaIssues.map(({ path }) => path)).toEqual([
        "blank",
        "item-id",
        "second",
      ]);
    });

    it("compares labels within each alternative and uses the visible option text", () => {
      const options = [
        { const: "a", title: "Name" },
        { const: "b", title: "Name" },
      ];
      const schema = {
        type: "object",
        properties: {
          select: { type: "string", oneOf: options },
          checklist: { type: "array", uniqueItems: true, items: { oneOf: options } },
          group: {
            type: "object",
            properties: { base: { ...text, title: "Name" } },
            oneOf: [
              { title: "First", properties: { a: { ...text, title: "Other" } } },
              {
                title: "Second",
                properties: { b: { ...text, title: "Other" }, c: { ...text, title: "Name" } },
              },
            ],
          },
        },
      };
      expect(validate(schema, "{}").schemaIssues.map(({ path }) => path)).toEqual([
        "checklist",
        "group.c",
      ]);
    });
  });

  it("compiles a schema set once", () => {
    let compilations = 0;
    const counting: SchemaValidator = {
      compile(schemas: SchemaSet): InstanceValidator {
        compilations += 1;
        return new AjvSchemaValidator().compile(schemas);
      },
    };
    const validation = new ValidationService(counting);
    const schemas = schemaSet({ "s.json": SCHEMA });
    for (const text of ["status: drafted\n", "status: settled\n"]) {
      const tree = parser.parse(text);
      validation.validate(schemas, buildFormModel(schemas, tree, text), tree);
    }
    expect(compilations).toBe(1);
  });
});
