import { describe, expect, it } from "vitest";
import {
  CommitService,
  DEFAULT_SETTINGS,
  FormService,
  readSettings,
  sharedSettings,
  type FormReady,
} from "../../src/application";
import { fieldChain, instanceSkeleton, REFUSALS, type YamlPath } from "../../src/domain";
import { FileSchemaLoader, YamlDocumentParser, YamlSourceEditor } from "../../src/infrastructure";
import { MemoryFileSource } from "../support/fixture-vault";
import { view } from "../support/schemas";
import { createValidation } from "../support/validation";

const macro = "onomasia:macro-table@2";
const model = "gnomon:model@4";

// Reduced fixtures retain the relevant contracts, including the referenced target and the
// nullable operation choices. The tests run without either producer's checkout.
const files = new MemoryFileSource({
  "registry.yml": `_schema: kleisis:schema-registry@2
schemas:
  ${macro}: macro.yml
  ${model}: model.yml
  sample:record@1: sample.yml
  sample:reserved@1: reserved.yml
  sample:placeholder@1: placeholder.yml
exports: []
resources: {}
`,
  "reserved.yml": `type: object
x-unfilled: [null]
required: [value]
properties:
  _schema: {const: 'sample:reserved@1'}
  value: {type: [integer, 'null']}
`,
  "placeholder.yml": `type: object
x-unfilled: [open]
required: [value]
properties:
  _schema: {const: 'sample:placeholder@1'}
  value: {type: [integer, 'null']}
`,
  "sample.yml": `type: object
properties:
  _schema: {const: 'sample:record@1'}
  value: {type: [string, 'null']}
  note: {type: string}
  items: {type: array, items: {type: [integer, 'null']}}
required: [value]
x-rules:
  - {check: required-when, field: note, when: {field: value, equals: null}}
`,
  "macro.yml": `type: object
required: [_schema, entries]
properties:
  _schema: {const: '${macro}'}
  entries:
    type: array
    items:
      type: object
      required: [id, target, binder, list, separator, class]
      properties:
        id: {type: string}
        target:
          oneOf:
            - {$ref: 'common.yml#/$defs/unit-target'}
            - {type: 'null'}
        binder: {type: [integer, 'null'], minimum: 1}
        list: {type: [integer, 'null'], minimum: 1}
        separator: {type: [string, 'null']}
        class: {type: [string, 'null']}
`,
  "common.yml": `$defs:
  unit-target:
    type: object
    required: [id, unit]
    properties:
      id: {type: string}
      unit: {type: string}
`,
  "model.yml": `type: object
properties:
  _schema: {const: '${model}'}
  operations:
    type: array
    items:
      type: object
      required: [kind, error]
      properties:
        kind: {enum: [restrict, limit, null]}
        error: {enum: [exact, controlled, null]}
`,
});
const example = `_schema: ${macro}
entries:
  - id: sum-op
    target: {id: example-model, unit: sum}
    binder: 1
    list: null
    separator: null
    class: null
  - id: lam
    target: null
    binder: null
    list: null
    separator: null
    class: null
`;
const paths: YamlPath[] = [
  ["entries", 0, "list"],
  ["entries", 0, "separator"],
  ["entries", 0, "class"],
  ["entries", 1, "target"],
  ["entries", 1, "binder"],
  ["entries", 1, "list"],
  ["entries", 1, "separator"],
  ["entries", 1, "class"],
];

const parser = new YamlDocumentParser();
const validation = createValidation();
const commits = new CommitService(parser, new YamlSourceEditor(), validation);

async function open(text: string, contracts: readonly string[] = [macro]): Promise<FormReady> {
  const settings = {
    ...DEFAULT_SETTINGS,
    schemaRegistry: "registry.yml",
    nullValueContracts: contracts,
  };
  const forms = new FormService(
    parser,
    new FileSchemaLoader(files),
    validation,
    () => settings,
    files,
  );
  const state = await forms.open("record.yml", text);
  if (state.status !== "form") throw new Error(state.status);
  return state;
}

describe("Contract-specific null answers", () => {
  it("persists exact identifiers and rejects malformed settings", () => {
    const settings = readSettings({ nullValueContracts: [macro] }).settings;
    expect(readSettings(sharedSettings(settings)).settings.nullValueContracts).toEqual([macro]);
    const invalid = readSettings({ nullValueContracts: ["onomasia:macro-table"] });
    expect(invalid.settings.nullValueContracts).toEqual([]);
    expect(invalid.dropped).toHaveLength(1);
  });

  it("keeps all eight macro answers and reports them missing under the default policy", async () => {
    const state = await open(example);
    expect(state.report.schemaIssues).toEqual([]);
    expect(state.report.issues).toEqual([]);
    const legacy = await open(example, ["onomasia:macro-table@1"]);
    expect(legacy.report.issues.map((issue) => issue.path)).toEqual(paths);
    expect(legacy.report.issues.every((issue) => issue.missing)).toBe(true);
  });

  it.each(paths.map((path) => ({ path })))(
    "clears and restores $path across a reopen",
    async ({ path }) => {
      const state = await open(example);
      expect(fieldChain(state.model.root, path)?.at(-1)).toMatchObject({
        node: { kind: "scalar", value: null },
        unfilled: false,
        mismatch: null,
        canSetNull: true,
      });
      const clear = commits.commit(state, example, { path, value: null });
      expect(clear.status).toBe("written");
      if (clear.status !== "written") return;
      expect(clear.state.report.issues).toMatchObject([{ path, missing: true }]);
      expect(fieldChain(clear.state.model.root, path)?.at(-1)?.node).toBeNull();
      const restored = commits.commit(clear.state, clear.text, { kind: "set-null", path });
      expect(restored.status).toBe("written");
      if (restored.status !== "written") return;
      expect(restored.state.report.issues).toEqual([]);
      expect(parser.parse(restored.text)).toEqual(parser.parse(example));
      expect((await open(restored.text)).report.issues).toEqual([]);
      expect(commits.commit(restored.state, restored.text, { kind: "set-null", path }).status).toBe(
        "unchanged",
      );
    },
  );

  it("uses the declared contract under a modeline and keeps an emptied mapping distinct from null", async () => {
    const header = "# yaml-language-server: $schema=sample.yml\n";
    const text = header + "value: null\n";
    const path = ["value"];
    const state = await open(text, ["sample:record@1"]);
    expect(state.model.unfilled.nullIsValue).toBe(true);
    expect(commits.commit(state, text, { path, value: null })).toMatchObject({
      status: "written",
      text: header + "{}\n",
    });
    const flow = header + "{value: null}\n";
    expect(
      commits.commit(await open(flow, ["sample:record@1"]), flow, { path, value: null }),
    ).toMatchObject({
      status: "written",
      text: header + "{}\n",
    });
  });

  it("restores a null target in a flow mapping without changing its neighbours", async () => {
    const text = `_schema: ${macro}\nentries: [{id: lam, target: null, binder: null, list: null, separator: null, class: null}]\n`;
    const path = ["entries", 0, "target"];
    const clear = commits.commit(await open(text), text, { path, value: null });
    expect(clear.status).toBe("written");
    if (clear.status !== "written") return;
    expect(clear.state.report.issues).toMatchObject([{ path, missing: true }]);
    expect(commits.commit(clear.state, clear.text, { kind: "set-null", path })).toMatchObject({
      status: "written",
      text,
    });
  });

  it("reports an invalid null at a non-nullable key", async () => {
    const state = await open(example.replace("id: lam", "id: null"));
    expect(state.report.issues).toMatchObject([{ path: ["entries", 1, "id"], missing: false }]);
  });

  it("keeps the bare and explicit placeholders of an unlisted Gnomon contract empty", async () => {
    const text = `_schema: ${model}\noperations:\n  - kind:\n    error: null\n`;
    const state = await open(text);
    expect(state.report.issues).toMatchObject([
      { path: ["operations", 0, "kind"], missing: true },
      { path: ["operations", 0, "error"], missing: true },
    ]);
    const path = ["operations", 0, "kind"];
    expect(fieldChain(state.model.root, path)?.at(-1)).toMatchObject({
      unfilled: true,
      canSetNull: false,
      options: [{ value: "restrict" }, { value: "limit" }],
    });
    expect(commits.commit(state, text, { path, kind: "set-null" })).toEqual({
      status: "refused",
      reason: REFUSALS.reservedNull,
    });
  });

  it.each(["null", "~", "Null", "", "!!null null"])(
    "interprets the parsed null token %j as data",
    async (token) => {
      const text = `_schema: sample:record@1\nvalue: ${token}\n`;
      const state = await open(text, ["sample:record@1"]);
      expect(state.report.issues).toMatchObject([{ path: ["note"], missing: true }]);
      expect((await open(text, [])).report.issues).toMatchObject([
        { path: ["value"], missing: true },
      ]);
    },
  );

  it("distinguishes a quoted string from a null answer and keeps aliases locked", async () => {
    const text =
      '_schema: sample:record@1\nvalue: "null"\nnote: &answer null\nitems: [*answer, 2]\n';
    const state = await open(text, ["sample:record@1"]);
    expect(fieldChain(state.model.root, ["value"])?.at(-1)).toMatchObject({
      value: "null",
      unfilled: false,
    });
    expect(state.report.issues).toMatchObject([{ path: ["note"], missing: false }]);
    const path = ["items", 0];
    expect(fieldChain(state.model.root, path)?.at(-1)).toMatchObject({
      value: null,
      unfilled: false,
    });
    expect(commits.commit(state, text, { path, value: 1 })).toEqual({
      status: "refused",
      reason: REFUSALS.locked,
    });
  });

  it("keeps flow sequence positions until the author explicitly removes an item", async () => {
    const text = "_schema: sample:record@1\nvalue: yes\nitems: [1, 2]\n";
    const state = await open(text, ["sample:record@1"]);
    const path = ["items", 0];
    const answer = commits.commit(state, text, { kind: "set-null", path });
    expect(answer.status).toBe("written");
    if (answer.status !== "written") return;
    expect(answer.text).toContain("items: [null, 2]");
    expect(commits.commit(answer.state, answer.text, { path, value: null })).toEqual({
      status: "refused",
      reason: REFUSALS.noPlaceholder,
    });
    expect(commits.commit(answer.state, answer.text, { path, kind: "remove-item" })).toMatchObject({
      status: "written",
      text: "_schema: sample:record@1\nvalue: yes\nitems: [2]\n",
    });
  });

  it("gives an explicit null reservation precedence over the setting", async () => {
    const text = "_schema: sample:reserved@1\nvalue: null\n";
    const state = await open(text, ["sample:reserved@1"]);
    expect(state.report.issues).toMatchObject([{ path: ["value"], missing: true }]);
    expect(state.model.unfilled.nullIsValue).toBe(false);
  });

  it("clears a required answer to its declared placeholder and preserves comments", async () => {
    const text = "_schema: sample:placeholder@1\nvalue: null # answer\n";
    const state = await open(text, ["sample:placeholder@1"]);
    expect(state.report.issues).toEqual([]);
    const clear = commits.commit(state, text, { path: ["value"], value: null });
    expect(clear).toMatchObject({
      status: "written",
      text: "_schema: sample:placeholder@1\nvalue: open # answer\n",
      state: { report: { issues: [{ path: ["value"], missing: true }] } },
    });
  });

  it("keeps a null constant even when an unanswered field takes a placeholder", () => {
    const schema = view({
      type: "object",
      required: ["answer", "empty"],
      properties: { answer: { const: null }, empty: { type: "string" } },
      "x-unfilled": ["open"],
    });
    expect(instanceSkeleton(schema, macro, "_schema", true)).toEqual({
      answer: null,
      empty: "open",
    });
    expect(instanceSkeleton(schema, macro)).toEqual({ answer: "open", empty: "open" });
  });

  it("uses the first declared scalar placeholder on creation", () => {
    const schema = view({
      type: "object",
      required: ["answer"],
      properties: { answer: { type: ["string", "null"] } },
      "x-unfilled": ["open", null],
    });
    expect(instanceSkeleton(schema, macro, "_schema", true)).toEqual({ answer: "open" });
  });

  it("retains explicit defaults and constants and omits unanswered keys on creation", () => {
    const schema = view({
      type: "object",
      required: ["_schema", "empty", "constant", "answer"],
      properties: {
        _schema: { const: macro },
        empty: { type: "string" },
        constant: { const: null },
        answer: { default: null },
      },
    });
    expect(instanceSkeleton(schema, macro, "_schema", true)).toEqual({
      _schema: macro,
      constant: null,
      answer: null,
    });
  });
});
