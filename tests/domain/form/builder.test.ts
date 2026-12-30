import { TARGET_REFERENCE } from "@anagraphe/read";
import { describe, expect, it } from "vitest";
import {
  buildFormModel,
  fieldChain,
  type Field,
  type FormModel,
  type JsonValue,
} from "../../../src/domain";
import { YamlDocumentParser } from "../../../src/infrastructure";
import { fieldAt } from "../../support/form-fields";
import { schemaSet } from "../../support/schemas";

const parser = new YamlDocumentParser();

function build(schema: JsonValue, text: string): FormModel {
  return buildFormModel(schemaSet({ "s.json": schema }), parser.parse(text), text);
}

describe("form model", () => {
  it("offers only admitted record units for a standalone target selector", () => {
    const schema = {
      properties: {
        item: {
          $ref: TARGET_REFERENCE,
          required: ["id", "unit"],
          "x-kind": "target-reference",
          "x-target-contract": ["example:catalog@1"],
          "x-target-link-label": "Open item",
        },
      },
    };
    const schemas = schemaSet({
      "record.json": schema,
      "addressing.json": {
        $id: TARGET_REFERENCE.slice(0, TARGET_REFERENCE.indexOf("#")),
        $defs: { target: { type: "object" } },
      },
    });
    for (const text of ["", "item: {id: catalog, unit: entry}\n"]) {
      const model = buildFormModel(schemas, parser.parse(text), text);
      expect(fieldAt(model.root, "item")).toMatchObject({
        kind: "target-reference",
        mismatch: null,
        logicalTarget: { label: "Open item" },
        targetReference: { local: [], contracts: ["example:catalog@1"] },
      });
    }
  });

  it("offers an annotated reference for a new item and preserves saved local labels", () => {
    const local = { type: "string", "x-units": ["claims"] };
    const schema = {
      properties: {
        claims: { type: "array", items: { type: "object", "x-identifier": "id" } },
        premises: {
          type: "array",
          items: {
            oneOf: [
              local,
              {
                type: "object",
                required: ["premise"],
                properties: {
                  premise: {
                    oneOf: [local, { $ref: TARGET_REFERENCE, required: ["id", "unit"] }],
                  },
                  role: { enum: ["definition", "assumption"] },
                  origin: { enum: ["stated", "supplied"] },
                },
              },
            ],
          },
        },
      },
    };
    const text = "claims: [{id: rule}, {id: example}]\npremises: [rule]\n";
    const schemas = schemaSet({
      "record.json": schema,
      "addressing.json": {
        $id: TARGET_REFERENCE.slice(0, TARGET_REFERENCE.indexOf("#")),
        $defs: { target: { type: "object" } },
      },
    });
    const model = buildFormModel(schemas, parser.parse(text), text);
    expect(fieldAt(model.root, "premises")).toMatchObject({
      items: [{ kind: "text", value: "rule" }],
      next: {
        kind: "group",
        children: [
          {
            label: "premise",
            kind: "target-reference",
            targetReference: { local: ["rule", "example"] },
          },
          { label: "role", required: false },
          { label: "origin", required: false },
        ],
      },
    });
  });

  it("reports choice declarations with unknown options or ambiguous unit sources", () => {
    const source = { contract: "example:record@1", collection: "entries", field: "type" };
    for (const rule of [
      { reference: "entry", sources: [source], by_kind: { a: ["other"] } },
      { reference: "entry", sources: [source, source], by_kind: { a: ["yes"] } },
      { reference: "entry", sources: [{ ...source, value: "a" }], by_kind: { a: ["yes"] } },
    ]) {
      const model = build(
        { properties: { answer: { enum: ["yes", "no"], "x-unit-choices": rule } } },
        "",
      );
      expect(model.schemaIssues).toEqual([
        { path: "answer", message: "Invalid x-unit-choices declaration." },
      ]);
    }
  });

  it("uses the schema of a structured union branch and keeps legacy scalar input editable", () => {
    const model = build(
      {
        properties: {
          target: {
            oneOf: [
              {
                type: "object",
                properties: { id: { type: "string", title: "record" }, unit: false },
              },
              { type: "string" },
            ],
          },
          legacy: { oneOf: [{ type: "array", items: { type: "string" } }, { type: "string" }] },
          absent: {
            oneOf: [
              { type: "null" },
              { type: "object", properties: { question: { type: "string" } } },
            ],
          },
        },
      },
      "target: {id: argument.result, unit: unexpected}\nlegacy: earlier prose\nabsent: null\n",
    );
    const target = fieldAt(model.root, "target");
    expect(target).toMatchObject({
      kind: "group",
      children: [{ label: "record", value: "argument.result" }],
      extraEntries: [{ key: "unit", text: "unexpected" }],
    });
    expect(fieldAt(model.root, "legacy")).toMatchObject({ kind: "text", value: "earlier prose" });
    expect(fieldAt(model.root, "absent")).toMatchObject({
      kind: "group",
      children: [{ label: "question" }],
    });
  });

  it("follows the order of the schema, with labels, requirements and values", () => {
    const model = build(
      {
        title: "Record",
        type: "object",
        required: ["id"],
        properties: {
          id: { type: "string", "x-kind": "label" },
          status: { title: "Status", enum: ["drafted", "settled"] },
          count: { type: "integer" },
        },
      },
      "count: 3\nid: q1\n",
    );
    expect(model.title).toBe("Record");
    const root = model.root;
    expect(root.kind).toBe("group");
    if (root.kind !== "group") return;
    expect(
      root.children.map((field) => [field.id, field.label, field.kind, field.required]),
    ).toEqual([
      ["id", "id", "label", true],
      ["status", "Status", "choice", false],
      ["count", "count", "number", false],
    ]);
    expect(fieldAt(root, "id")).toMatchObject({ value: "q1", node: { kind: "scalar" } });
    expect(fieldAt(root, "status")).toMatchObject({ value: null, node: null });
    expect(fieldAt(root, "status")).toMatchObject({
      options: [{ value: "drafted" }, { value: "settled" }],
    });
  });

  it("hides only the reserved root _schema field", () => {
    const model = build(
      {
        type: "object",
        properties: {
          _schema: { const: "vault:record@1" },
          nested: {
            type: "object",
            properties: { _schema: { type: "string" } },
          },
        },
      },
      "_schema: vault:record@1\nnested:\n  _schema: domain value\n",
    );
    if (model.root.kind !== "group") throw new Error("expected a group");
    expect(model.root.children.map(({ key }) => key)).toEqual(["nested"]);
    expect(fieldAt(model.root, "nested._schema")).toMatchObject({ value: "domain value" });
  });

  it("builds the fields of keys admitted by a pattern, and lists the other keys apart", () => {
    const model = build(
      {
        type: "object",
        properties: { a: { type: "string" } },
        patternProperties: { "^x-": { type: "number" } },
        additionalProperties: false,
      },
      "other: [1, 2]\nx-size: 4\na: text\n",
    );
    const root = model.root;
    if (root.kind !== "group") throw new Error("expected a group");
    expect(root.children.map((field) => [field.id, field.kind])).toEqual([
      ["a", "text"],
      ["x-size", "number"],
    ]);
    expect(root.extraEntries).toEqual([{ id: "other", key: "other", text: "[1, 2]" }]);
  });

  it("reads a declared key with spaces, and keeps the keys admitted by a pattern verbatim", () => {
    const model = build(
      {
        type: "object",
        properties: { empty_hint: { type: "string" }, "baseline-set": { type: "string" } },
        additionalProperties: { type: "string" },
      },
      "damping-ratio: x\n",
    );
    expect(fieldAt(model.root, "empty_hint").label).toBe("empty hint");
    expect(fieldAt(model.root, "baseline-set").label).toBe("baseline set");
    expect(fieldAt(model.root, "damping-ratio").label).toBe("damping-ratio");
  });

  it("builds the items of sequences and the entries of keyed records", () => {
    const model = build(
      {
        type: "object",
        properties: {
          rows: { type: "array", items: { properties: { name: { type: "string" } } } },
          terms: {
            type: "object",
            additionalProperties: { properties: { tags: { type: "array" } } },
          },
        },
      },
      "rows:\n  - name: a\n  - name: b\nterms:\n  t-1:\n    tags: [x]\n",
    );
    expect(fieldAt(model.root, "rows").kind).toBe("table");
    expect(fieldAt(model.root, "rows[1].name")).toMatchObject({ value: "b", label: "name" });
    expect(fieldAt(model.root, "rows[0]").label).toBe("#1");
    expect(fieldAt(model.root, "terms").kind).toBe("keyed-records");
    expect(fieldAt(model.root, "terms.t-1.tags[0]")).toMatchObject({ value: "x", kind: "text" });
  });

  it("locks the values reached through an alias or a merge key", () => {
    const text = [
      "defaults: &defaults",
      "  unit: radian",
      "  precision: 3",
      "nominal: &nominal 9.81",
      "case:",
      "  <<: *defaults",
      "  gravity: *nominal",
      "  precision: 4",
      "",
    ].join("\n");
    const scalar = { type: ["string", "number"] };
    const model = build(
      {
        type: "object",
        properties: {
          case: {
            type: "object",
            properties: { unit: scalar, precision: scalar, gravity: scalar },
          },
        },
      },
      text,
    );
    expect(fieldAt(model.root, "case.gravity")).toMatchObject({ value: 9.81, lock: "alias" });
    expect(fieldAt(model.root, "case.precision")).toMatchObject({ value: 4, lock: null });
    expect(fieldAt(model.root, "case.unit")).toMatchObject({ value: "radian", lock: "merge" });
  });

  it("locks every field below a schema declaring `readOnly`, before an alias or a merge", () => {
    const text = [
      "defaults: &defaults",
      "  unit: radian",
      "rows:",
      "  - name: a",
      "    tags: [x]",
      "case:",
      "  <<: *defaults",
      "  copy: *defaults",
      "",
    ].join("\n");
    const row = {
      type: "object",
      properties: { name: { type: "string" }, tags: { type: "array", items: { type: "string" } } },
    };
    const model = build(
      {
        type: "object",
        readOnly: true,
        properties: {
          defaults: { type: "object", properties: { unit: { type: "string" } } },
          rows: { type: "array", "x-kind": "table", items: row },
          case: {
            type: "object",
            properties: { unit: { type: "string" }, copy: { type: "object" } },
          },
          absent: { type: "string" },
        },
      },
      text,
    );
    const locks = (field: Field): (string | null)[] => [
      field.lock,
      ...("children" in field ? field.children.flatMap(locks) : []),
      ...("items" in field ? [...field.items, ...(field.next ? [field.next] : [])] : []).flatMap(
        locks,
      ),
    ];
    expect(new Set(locks(model.root))).toEqual(new Set(["read-only"]));
    expect(fieldAt(model.root, "case.unit").lock).toBe("read-only");
    expect(fieldAt(model.root, "case.copy").lock).toBe("read-only");
    expect(fieldAt(model.root, "rows[0].tags[0]").lock).toBe("read-only");
  });

  it("reads `readOnly` from any layer of a composition, and locks only the subtree declaring it", () => {
    const model = build(
      {
        type: "object",
        properties: {
          note: { type: "string" },
          derived: {
            allOf: [{ readOnly: true }, { readOnly: false }],
            type: "object",
            properties: { value: { type: "string" } },
          },
        },
      },
      "note: a\nderived:\n  value: b\n",
    );
    expect(fieldAt(model.root, "note").lock).toBeNull();
    expect(fieldAt(model.root, "derived").lock).toBe("read-only");
    expect(fieldAt(model.root, "derived.value").lock).toBe("read-only");
  });

  it("displays a value of the wrong shape as text", () => {
    const model = build(
      {
        type: "object",
        properties: { name: { type: "string" }, group: { type: "object", properties: {} } },
      },
      "name:\n  nested: 1\ngroup: open\n",
    );
    expect(fieldAt(model.root, "name").mismatch).toBe("nested: 1\n");
    expect(fieldAt(model.root, "group").mismatch).toBe("open");
  });

  it("marks the unfilled values, drops them from the options, and fits them to collections", () => {
    const model = build(
      {
        type: "object",
        "x-unfilled": ["open", []],
        properties: {
          status: { enum: ["drafted", "open", "settled"] },
          title: { type: "string" },
          note: { type: "string" },
          count: { type: "integer" },
          group: { type: "object", properties: { a: { type: "string" } } },
          list: { type: "array", items: { type: "string" } },
        },
      },
      "status: open\ntitle: open\nnote: open ended\ncount:\ngroup: open\nlist: []\n",
    );
    const scalar = (id: string): unknown => {
      const field = fieldAt(model.root, id);
      return "value" in field ? [field.value, field.unfilled] : null;
    };
    expect(["status", "title", "note", "count"].map(scalar)).toEqual([
      ["open", true],
      ["open", true],
      ["open ended", false],
      [null, true],
    ]);
    const status = fieldAt(model.root, "status");
    expect("options" in status && status.options.map((option) => option.value)).toEqual([
      "drafted",
      "settled",
    ]);
    expect(fieldAt(model.root, "group").mismatch).toBeNull();
    expect(fieldAt(model.root, "group.a")).toMatchObject({ node: null, unfilled: true });
    expect(fieldAt(model.root, "list")).toMatchObject({ mismatch: null, unfilled: true });
    expect(model.root.unfilled).toBe(false);
  });

  it("selects the alternative whose required keys are present", () => {
    const model = build(
      {
        type: "object",
        properties: {
          link: {
            oneOf: [
              { title: "Declared", required: ["term"], properties: { term: { type: "string" } } },
              {
                title: "Undeclared",
                required: ["external"],
                properties: { external: { type: "string" } },
              },
            ],
          },
        },
      },
      "link:\n  external: quality factor\n",
    );
    const link = fieldAt(model.root, "link");
    expect(link).toMatchObject({
      kind: "alternatives",
      alternatives: ["Declared", "Undeclared"],
      selectedAlternative: 1,
    });
    expect(fieldAt(model.root, "link.external")).toMatchObject({ required: true });
  });

  it("reports an unknown x-kind as a schema issue, and derives the kind", () => {
    const model = build(
      { type: "object", properties: { a: { type: "string", "x-kind": "formula" } } },
      "a: x\n",
    );
    expect(fieldAt(model.root, "a").kind).toBe("text");
    expect(model.schemaIssues).toEqual([
      { path: "a", message: "The keyword `x-kind` names no field kind: `formula`." },
    ]);
  });

  it("carries valid tree roles and reports an unknown role", () => {
    const model = build(
      {
        type: "object",
        properties: {
          nodes: {
            type: "array",
            "x-kind": "tree",
            items: {
              type: "object",
              properties: {
                title: { type: "string", "x-tree-role": "label" },
                depth: { type: "integer", "x-tree-role": "depth" },
                extra: { type: "string", "x-tree-role": "unknown" },
              },
            },
          },
        },
      },
      "nodes:\n  - title: Root\n    depth: 0\n    extra: x\n",
    );
    expect(fieldAt(model.root, "nodes[0].title")).toMatchObject({ treeRole: "label" });
    expect(fieldAt(model.root, "nodes[0].depth")).toMatchObject({ treeRole: "depth" });
    expect(model.schemaIssues).toContainEqual({
      path: "nodes[0].extra",
      message: "The keyword `x-tree-role` names no tree role: `unknown`.",
    });
  });

  it("reports each defect of a malformed x-composition, and reads no declaration from it", () => {
    const declaration = {
      source: "template",
      values: "template",
      valueId: "id",
      valueText: "text",
      text: "/body",
      opening: "/open",
      closing: "close",
      slots: "/slots",
      slotId: "/id",
      slotRequired: "/required",
      slotDescription: "/description",
    };
    const model = build(
      {
        type: "object",
        properties: {
          message: { type: "object", "x-composition": declaration },
          note: { type: "object", "x-composition": "body" },
        },
      },
      "message: {}\nnote: {}\n",
    );
    expect(fieldAt(model.root, "message")).not.toHaveProperty("compositionDeclaration");
    expect(model.schemaIssues).toEqual(
      expect.arrayContaining([
        {
          path: "message",
          message:
            "The keyword `x-composition` is ignored: `copyLabel` must hold a nonempty string.",
        },
        {
          path: "message",
          message: "The keyword `x-composition` is ignored: `closing` must hold a JSON Pointer.",
        },
        {
          path: "message",
          message:
            "The keyword `x-composition` is ignored: `source` and `values` must name different fields.",
        },
        {
          path: "note",
          message: "The keyword `x-composition` is ignored: its value must be a mapping.",
        },
      ]),
    );
    expect(model.schemaIssues.filter(({ path }) => path === "message")).toHaveLength(3);
  });

  it("aligns a formula on the left by x-align, and centres it otherwise", () => {
    const formula = (align?: string): JsonValue =>
      align === undefined
        ? { type: "string", "x-kind": "latex" }
        : { type: "string", "x-kind": "latex", "x-align": align };
    const model = build(
      {
        type: "object",
        properties: {
          plain: formula(),
          left: formula("left"),
          center: formula("center"),
          right: formula("right"),
          text: { type: "string", "x-align": "left" },
          rows: {
            type: "array",
            items: {
              type: "object",
              properties: { expression: formula("left"), name: { type: "string" } },
            },
          },
        },
      },
      "rows:\n  - expression: x\n",
    );
    const aligns = ["plain", "left", "center", "right", "text", "rows[0].expression"].map((id) => [
      id,
      (fieldAt(model.root, id) as { align?: string }).align,
    ]);
    expect(aligns).toEqual([
      ["plain", "center"],
      ["left", "left"],
      ["center", "center"],
      ["right", "center"],
      ["text", "center"],
      ["rows[0].expression", "left"],
    ]);
  });

  it("builds the declared fields of an empty document", () => {
    const model = build({ type: "object", properties: { a: { type: "string" } } }, "");
    expect(fieldAt(model.root, "a")).toMatchObject({ node: null, value: null });
  });

  it("builds the next item of each sequence and the entry template of keyed mappings", () => {
    const model = build(
      {
        type: "object",
        properties: {
          rows: {
            type: "array",
            "x-collapsed": true,
            items: { type: "object", properties: { name: { type: "string" } } },
          },
          terms: {
            type: "object",
            additionalProperties: { type: "object", properties: { label: { type: "string" } } },
          },
        },
      },
      "rows:\n  - name: a\nterms:\n  t1:\n    label: x\n",
    );
    const rows = fieldAt(model.root, "rows");
    if (!("items" in rows)) throw new Error("expected a sequence");
    expect(rows.collapsed).toBe(true);
    expect(rows.next).toMatchObject({ id: "rows[1]", node: null, kind: "group" });
    expect(rows.next?.key).not.toBe(rows.items[0]?.key);
    const terms = fieldAt(model.root, "terms");
    if (!("children" in terms)) throw new Error("expected a mapping");
    expect(terms.kind).toBe("keyed-table");
    expect(terms.entryTemplate).toMatchObject({ id: 'terms[""]', node: null });
  });

  it("reaches the next item and a new keyed entry by field path, for commits", () => {
    const model = build(
      {
        type: "object",
        properties: {
          rows: {
            type: "array",
            items: { type: "object", properties: { name: { type: "string" } } },
          },
          terms: {
            type: "object",
            additionalProperties: { type: "object", properties: { label: { type: "string" } } },
          },
        },
      },
      "rows: []\nterms: {}\n",
    );
    const next = fieldChain(model.root, ["rows", 0, "name"])?.at(-1);
    expect(next).toMatchObject({ id: "rows[0].name", node: null });
    const entry = fieldChain(model.root, ["terms", "new-term"])?.at(-1);
    expect(entry).toMatchObject({ id: "terms.new-term", label: "new-term", key: "new-term" });
    expect(fieldChain(model.root, ["terms", "new-term", "label"])?.at(-1)).toMatchObject({
      id: "terms.new-term.label",
      uid: "terms.new-term.label",
    });
    expect(fieldChain(model.root, ["rows", 1])).toBeNull();
  });

  it("opens recursive alternatives on demand and preserves nested values", () => {
    const schema = {
      type: "object",
      properties: { condition: { $ref: "#/$defs/condition" } },
      $defs: {
        condition: {
          oneOf: [
            {
              required: ["not"],
              properties: { not: { $ref: "#/$defs/condition", "x-kind": "alternatives" } },
            },
            { required: ["name"], properties: { name: { type: "string" } } },
          ],
        },
      },
    };
    const atom = build(schema, "condition: {name: ready}\n");
    expect(fieldAt(atom.root, "condition.name")).toMatchObject({ value: "ready" });
    const nested = build(schema, "condition: {not: {not: {not: {not: {not: {name: ready}}}}}}\n");
    expect(fieldAt(nested.root, "condition.not.not.not.not.not.name")).toMatchObject({
      value: "ready",
    });
    const path = ["condition", "not", "not", "name"];
    expect(fieldChain(atom.root, path)?.at(-1)).toMatchObject({ node: null, required: true });
    expect(fieldChain(atom.root, path)?.at(-1)).toBe(fieldChain(atom.root, path)?.at(-1));
  });

  it("builds the fields of every alternative, the unmatched ones included", () => {
    const model = build(
      {
        type: "object",
        properties: {
          source: {
            oneOf: [
              { title: "Book", required: ["isbn"], properties: { isbn: { type: "string" } } },
              { title: "Paper", required: ["doi"], properties: { doi: { type: "string" } } },
            ],
          },
        },
      },
      "source:\n  isbn: x\n",
    );
    const source = fieldAt(model.root, "source");
    if (!("alternativeChildren" in source)) throw new Error("expected a mapping");
    expect(source.selectedAlternative).toBe(0);
    expect(source.alternativeChildren.map((fields) => fields.map((field) => field.id))).toEqual([
      ["source.isbn"],
      ["source.doi"],
    ]);
    expect(fieldChain(model.root, ["source", "doi"])?.at(-1)).toMatchObject({ node: null });
  });

  it("hides the root field of the binding key that the consumer names", () => {
    const schema = {
      type: "object",
      properties: { contract: { const: "vault:record@1" }, _schema: { type: "string" } },
    };
    const text = "contract: vault:record@1\n_schema: domain value\n";
    const model = buildFormModel(
      schemaSet({ "s.json": schema }),
      parser.parse(text),
      text,
      undefined,
      "contract",
    );
    expect(model.bindingKey).toBe("contract");
    expect(() => fieldAt(model.root, "contract")).toThrow("No field");
    expect(fieldAt(model.root, "_schema")).toMatchObject({ value: "domain value" });
  });
});
