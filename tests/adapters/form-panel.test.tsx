// @vitest-environment happy-dom
/**
 * Boxes at the top of the form and message of an unbound file, in a simulated DOM: the box of
 * issues lists the counts of each kind with the fields reached from them, both boxes put each
 * message in a column after its path,
 * and the message of an unbound file names the line of the modeline after its place.
 */
import { cleanup, fireEvent, render } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  FormService,
  type FormState,
  type TargetLookup,
  type SessionSnapshot,
} from "../../src/application";
import { createDefaultRegistry } from "../../src/adapters/obsidian/ui/default-registry";
import { FoldState } from "../../src/adapters/obsidian/ui/fold-state";
import { FormPanel } from "../../src/adapters/obsidian/ui/form-panel";
import { HelpState } from "../../src/adapters/obsidian/ui/help-state";
import { NO_ICONS } from "../../src/adapters/obsidian/ui/icon";
import { OptionalFieldState } from "../../src/adapters/obsidian/ui/optional-field-state";
import { IMMEDIATE_SCHEDULER } from "../../src/adapters/obsidian/ui/rendering/render-queue";
import { TEXT_RENDERER } from "../../src/adapters/obsidian/ui/rendering/value-renderer";
import type { CheckerEnvironment, Commit, YamlPath } from "../../src/domain";
import { FileSchemaLoader, YamlDocumentParser } from "../../src/infrastructure";
import { MemoryFileSource } from "../support/fixture-vault";
import { createValidation } from "../support/validation";

const SCHEMA = [
  "type: object",
  "required: [title, status, ghost]",
  "x-unfilled: [open]",
  "properties:",
  "  title: { type: string }",
  "  status: { enum: [drafted, settled, open] }",
  "  count: { type: integer }",
].join("\n");

afterEach(cleanup);

async function stateOf(
  text: string,
  schema = SCHEMA,
  host: Partial<CheckerEnvironment> = {},
): Promise<FormState> {
  const forms = new FormService(
    new YamlDocumentParser(),
    new FileSchemaLoader(new MemoryFileSource({ "s.yaml": schema })),
    createValidation(host),
    () => ({
      ...DEFAULT_SETTINGS,
      nullValueContracts: ["sample:record@1"],
      pathRules: [{ pattern: "bound/*.yml", schema: "s.yaml" }],
    }),
  );
  return forms.open(text === "" ? "free.yml" : "bound/r.yml", text);
}

function renderPanel(
  state: FormState,
  reveal: (path: YamlPath) => void = () => undefined,
  targets: TargetLookup = () => null,
  commit: (edit: Commit) => void = () => undefined,
  renderer = TEXT_RENDERER,
  help = new HelpState(),
): Element {
  const snapshot: SessionSnapshot = {
    state,
    form: state.status === "form" ? state : null,
    errors: new Map(),
  };
  return render(
    <FormPanel
      snapshot={snapshot}
      registry={createDefaultRegistry()}
      commit={commit}
      commitAll={() => false}
      confirmLoss={() => Promise.resolve(false)}
      commitDelay={DEFAULT_SETTINGS.commitDelay}
      folds={new FoldState()}
      help={help}
      optionalFields={new OptionalFieldState()}
      renderer={renderer}
      scheduler={IMMEDIATE_SCHEDULER}
      paintIcon={NO_ICONS}
      references={() => null}
      targets={targets}
      graphPresentationOverrides={[]}
      reveal={reveal}
      onOpenSource={() => undefined}
    />,
  ).container;
}

it("renders only the formulas in field names, including table columns and help headings", async () => {
  const state = await stateOf(
    "aim: explanation\nrows: [{rate: 1}]\nplain: value\n",
    `type: object
properties:
  aim: {type: string, title: 'epistemic aim $A$', description: the kind of knowledge sought}
  plain: {type: string, title: 'cost $5 and a literal_key'}
  rows:
    type: array
    title: 'rates $\\lambda$'
    items:
      type: object
      properties:
        rate: {type: number, title: 'rate $x_i$ at $t$', description: the observed rate}
`,
  );
  const renderer: typeof TEXT_RENDERER = {
    ...TEXT_RENDERER,
    render(target, kind, text, display) {
      target.textContent = kind === "latex" && display === "inline" ? "⟨" + text + "⟩" : text;
      return () => target.replaceChildren();
    },
  };
  const help = new HelpState();
  help.setAll(true);
  const panel = renderPanel(state, undefined, undefined, undefined, renderer, help);
  expect(panel.querySelector('[data-path="aim"] .ekphrasis-field-name')?.textContent).toBe(
    "epistemic aim ⟨A⟩",
  );
  expect(panel.querySelector('[data-path="plain"] .ekphrasis-field-name')?.textContent).toBe(
    "cost $5 and a literal_key",
  );
  expect(panel.querySelector('[data-path="rows"] .ekphrasis-field-name')?.textContent).toBe(
    "rates ⟨\\lambda⟩",
  );
  expect(panel.querySelector("th")?.textContent).toContain("rate ⟨x_i⟩ at ⟨t⟩");
  expect(panel.querySelector(".ekphrasis-help-title")?.textContent).toBe("rate ⟨x_i⟩ at ⟨t⟩");
});

it("renders null answers separately from empty controls and dispatches distinct edits", async () => {
  const state = await stateOf(
    "value: null\nchoice: null\nrows: [{amount: null, note: null}]\n",
    `type: object
required: [value, choice, next]
properties:
  _schema: {const: 'sample:record@1'}
  value: {type: [integer, 'null']}
  choice: {enum: [null, 'null', other]}
  next: {type: [string, 'null']}
  rows:
    type: array
    items:
      type: object
      properties:
        amount: {type: [integer, 'null']}
        note: {type: [string, 'null'], readOnly: true}
`,
  );
  const edits: Commit[] = [];
  const panel = renderPanel(state, undefined, undefined, (edit) => edits.push(edit));
  expect(panel.querySelector('[data-path="value"] code')?.textContent).toBe("null");
  expect(panel.querySelector('[data-path="next"] textarea')?.getAttribute("placeholder")).toBe("—");
  expect(
    Array.from(panel.querySelectorAll(".ekphrasis-table-cell code"), (node) => node.textContent),
  ).toEqual(["null", "null"]);
  expect(panel.querySelector('button[aria-label="Clear note"]')).toBeNull();
  const choice = panel.querySelector<HTMLSelectElement>('[data-path="choice"] select')!;
  expect(Array.from(choice.options, (option) => option.textContent)).toEqual([
    "—",
    "null",
    '"null"',
    "other",
  ]);
  expect(choice.selectedOptions[0]?.textContent).toBe("null");
  fireEvent.click(panel.querySelector('button[aria-label="Clear value"]')!);
  fireEvent.click(panel.querySelector('button[aria-label="Set next to null"]')!);
  fireEvent.change(choice, { target: { value: "" } });
  fireEvent.change(choice, { target: { value: "0" } });
  expect(edits).toEqual([
    { path: ["value"], value: null },
    { kind: "set-null", path: ["next"] },
    { path: ["choice"], value: null },
    { kind: "set-null", path: ["choice"] },
  ]);
});

it("keeps a named record identifiable while folded", async () => {
  const state = await stateOf(
    "rows: [{id: first}]",
    `
type: object
properties:
  rows:
    type: array
    x-kind: records
    items:
      type: object
      x-collapsed: true
      properties:
        id: {type: string, x-kind: label}
`,
  );
  expect(renderPanel(state).querySelector('button[aria-label="Expand #1 first"]')).not.toBeNull();
});

describe("checklists from linked records", () => {
  const schema = `
type: object
properties:
  catalogue: {type: object}
  selection: {type: object}
  picked:
    type: array
    x-kind: choices
    items: {type: string, x-kind: choice}
    x-rules:
      - check: choices-from
        reference: selection
        linked:
          - {path: catalogue, contract: test:catalogue@1}
          - {path: inventory, contract: test:inventory@1}
        candidates: items[*].id
        sources:
          - {key: "groups[*].id", values: "fixed[*]"}
          - {key: "groups[*].id", values: "axes[*]", match: axis}
`;
  const record = "catalogue: {id: first}\nselection: {id: first, unit: pair}\npicked: [a, b]";
  const catalogue = {
    inventory: { id: "stock" },
    groups: [{ id: "pair", fixed: ["a"], axes: ["size"] }],
  };
  const inventory = {
    items: [
      { id: "a", axis: "color" },
      { id: "b", axis: "size" },
      { id: "c", axis: "color" },
    ],
  };
  const host: Partial<CheckerEnvironment> = {
    linkedRecord: (target, contract) => {
      if (target.id === "first" && contract === "test:catalogue@1") return catalogue;
      if (target.id === "stock" && contract === "test:inventory@1") return inventory;
      return null;
    },
  };
  it("offers the linked labels, preserving fixed selections", async () => {
    const state = await stateOf(record, schema, host);
    if (state.status !== "form") throw Error(state.status);
    expect(state.report.schemaIssues).toEqual([]);
    expect(state.report.issues).toEqual([]);
    const labels = renderPanel(state).querySelectorAll('[data-path="picked"] label');
    expect(Array.from(labels, (label) => label.textContent)).toEqual(["a", "b"]);
  });
  it("rejects a unit from a different record even with the same label", async () => {
    const state = await stateOf(record.replace("first, unit", "other, unit"), schema, host);
    if (state.status !== "form") throw Error(state.status);
    expect(state.report.choices.get("picked")?.size).toBe(0);
    expect(state.report.issues.length).toBeGreaterThan(0);
  });
});

describe("checklists from related rows", () => {
  const schema = `
type: object
properties:
  items:
    type: array
    x-kind: records
    items:
      type: object
      x-identifier: id
      properties:
        id: {type: string}
        axis: {type: string}
        source: {type: string}
  groups:
    type: array
    x-kind: records
    items:
      type: object
      x-identifier: id
      properties:
        id: {type: string}
        axes: {type: array, items: {type: string}}
  rows:
    type: array
    x-kind: records
    items:
      type: object
      properties:
        group: {type: string, x-kind: choice, x-units: [groups]}
        inputs:
          type: array
          x-kind: records
          items:
            type: object
            properties:
              role: {type: string}
              selected: {type: array, items: {type: string}}
        result:
          type: array
          x-kind: choices
          items: {type: string, x-kind: choice, x-units: [items]}
          x-rules:
            - check: choices-from
              reference: group
              candidates: items[*].id
              within:
                rows: rows[*].inputs[*]
                when: {field: role, equals: witness}
                values: selected
                otherwise_without: source
              sources:
                - {key: "groups[*].id", values: "axes[*]", match: axis}
`;
  const record = `
items:
  - {id: first, axis: device, source: A}
  - {id: second, axis: device, source: B}
  - {id: generic, axis: device}
  - {id: parameter, axis: input}
  - {id: fixed, axis: input, source: B}
groups: [{id: pair, axes: [device, input]}]
rows:
  - group: pair
    inputs: [{role: witness, selected: [first]}]
    result: [first, parameter]
  - group: pair
    inputs: [{role: witness, selected: [second, fixed]}]
    result: [second, fixed]
`;
  it("limits each axis independently and keeps the two rows separate", async () => {
    const state = await stateOf(record, schema);
    if (state.status !== "form") throw Error(state.status);
    expect(state.report.issues).toEqual([]);
    const panel = renderPanel(state);
    const labels = (index: number) =>
      Array.from(
        panel.querySelectorAll(`[data-path="rows[${index}].result"] label`),
        (el) => el.textContent,
      );
    expect(labels(0)).toEqual(["first", "parameter"]);
    expect(labels(1)).toEqual(["second", "fixed"]);
  });
  it("keeps a foreign selection visible and locates the error on its item", async () => {
    const state = await stateOf(record.replace("first, parameter", "second, parameter"), schema);
    if (state.status !== "form") throw Error(state.status);
    expect(state.report.issues).toMatchObject([
      { id: "rows[0].result[0]", checker: "choices-from" },
    ]);
    expect(renderPanel(state).textContent).toContain("second (not admitted)");
  });
});

describe("navigation by declared graph roles", () => {
  const schema = `
type: object
properties:
  items:
    type: array
    x-kind: records
    x-graph-role: nodes
    items:
      type: object
      x-identifier: code
      properties:
        code: {type: string, x-graph-role: node-id}
  rules:
    type: array
    x-kind: records
    x-graph-role: edges
    items:
      type: object
      properties:
        name: {type: string}
        given:
          type: array
          items:
            oneOf:
              - {type: string, x-units: [items], x-graph-role: edge-source}
              - type: object
                properties:
                  input: {type: string, x-units: [items], x-graph-role: edge-source}
        result: {type: string, x-units: [items], x-graph-role: edge-target}
        note: {type: string, x-graph-role: edge-label}
        comment: {type: string, x-units: [items]}
`;
  const record = `
items: [{code: A}, {code: B}, {code: C}]
rules:
  - {name: first, given: [A, {input: B}], result: C, note: under P, comment: C}
  - {name: second, given: [B], result: C}
`;
  it("preserves joint inputs and independent rows, and reveals their original fields", async () => {
    const called: YamlPath[] = [];
    const panel = renderPanel(await stateOf(record, schema), (path) => called.push(path));
    const target = panel.querySelector('[data-path="items[2]"] .ekphrasis-record-links');
    expect(Array.from(target?.querySelectorAll("li") ?? [], (row) => row.textContent)).toEqual([
      "firstA + B → Cunder P",
      "secondB → C",
    ]);
    expect(target?.textContent).not.toContain("Used in");
    const buttons = target?.querySelectorAll("button");
    buttons?.[0]?.click();
    buttons?.[2]?.click();
    expect(called).toEqual([
      ["rules", 0],
      ["items", 1, "code"],
    ]);
    expect(
      panel.querySelector('[data-path="items[1]"] .ekphrasis-record-links')?.textContent,
    ).toContain("Used in");
  });
  it("takes direction from the schema and ignores undeclared references", async () => {
    const changed = schema.replace("x-graph-role: edge-target", "");
    const panel = renderPanel(await stateOf(record, changed));
    expect(panel.querySelector(".ekphrasis-record-links")).toBeNull();
  });
  it("does not link ambiguous identifiers", async () => {
    const panel = renderPanel(await stateOf(record.replace("code: B", "code: A"), schema));
    expect(
      panel
        .querySelector('[data-path="items[2]"] .ekphrasis-record-links')
        ?.querySelectorAll("button").length,
    ).toBe(2);
  });
});

describe("roles on a selected argument premise", () => {
  const schema = `
type: object
properties:
  _schema: {const: "example:record@1"}
  claims:
    type: array
    items:
      x-identifier: id
      type: object
      properties:
        id: {type: string}
        kind: {type: string}
  reasonings:
    type: array
    items:
      type: object
      properties:
        role: {enum: [counterexample, witness]}
        premises:
          type: array
          x-kind: records
          items:
            type: object
            required: [premise]
            properties:
              premise: {oneOf: [{type: string}, {type: object}]}
              role:
                enum: [definition, assumption]
                x-unit-choices:
                  reference: premise
                  sources:
                    - {contract: "example:record@1", collection: claims, field: kind}
                    - {contract: "example:proof@1", collection: posits, value: posit}
                  by_kind:
                    proposition: [definition, assumption]
                    posit: [assumption]
              origin: {enum: [stated, supplied]}
`;
  const text = `
claims:
  - {id: rule, kind: proposition}
  - {id: sample, kind: observation}
  - {id: count, kind: measurement}
  - {id: model, kind: construction}
reasonings:
  - role: counterexample
    premises:
      - {premise: rule}
      - {premise: sample}
      - {premise: count}
      - {premise: model}
      - {premise: sample, role: assumption}
      - {premise: rule, role: assumption}
`;

  it("offers a role only for a proposition and keeps origin independent", async () => {
    const panel = renderPanel(await stateOf(text, schema));
    const options = (index: number) =>
      Array.from(
        panel.querySelectorAll(
          `[data-path="reasonings[0].premises[${index}]"] .ekphrasis-optional-field-adder option`,
        ),
        (option) => option.textContent,
      );
    expect(options(0)).toEqual(["+ Add a field", "role", "origin"]);
    for (const index of [1, 2, 3]) expect(options(index)).toEqual(["+ Add a field", "origin"]);
    expect(panel.querySelector('[data-path="reasonings[0].role"]')?.textContent).toContain(
      "counterexample",
    );
    const stale = panel.querySelector('[data-path="reasonings[0].premises[4].role"]');
    expect(stale?.textContent).toContain("assumption (not admitted)");
    expect(stale?.querySelector('[aria-label="Remove role"]')).not.toBeNull();
    expect(stale?.textContent).not.toContain("definition");
    const role = panel.querySelector('[data-path="reasonings[0].premises[5].role"] select');
    expect(
      Array.from(role?.querySelectorAll("option") ?? [], (option) => option.textContent),
    ).toEqual(["—", "definition", "assumption"]);
  });

  it("restricts qualified references by their resolved collection and claim kind", async () => {
    const qualified = text
      .replace("premise: rule", "premise: {id: argument.other, unit: a}")
      .replace("premise: sample}", "premise: {id: argument.other, unit: b}}")
      .replace("premise: count}", "premise: {id: proof.other, unit: c}, role: assumption}");
    const state = await stateOf(qualified, schema);
    const panel = renderPanel(state, undefined, ({ unit }) => ({
      status: "found",
      path: "other.yml",
      subpath: "#unit",
      unit:
        unit === "c"
          ? { contract: "example:proof@1", collection: "posits", fields: {} }
          : {
              contract: "example:record@1",
              collection: "claims",
              fields: { kind: unit === "a" ? "proposition" : "observation" },
            },
    }));
    expect(panel.querySelector('[data-path="reasonings[0].premises[0]"]')?.textContent).toContain(
      "role",
    );
    expect(
      panel.querySelector('[data-path="reasonings[0].premises[1]"]')?.textContent,
    ).not.toContain("role");
    const posit = panel.querySelector('[data-path="reasonings[0].premises[2].role"]');
    expect(posit?.textContent).toContain("assumption");
    expect(posit?.textContent).not.toContain("definition");
  });

  it("changes the options when the declaration changes, without changing code", async () => {
    const changed = schema.replace(
      "proposition: [definition, assumption]",
      "proposition: [definition]",
    );
    const panel = renderPanel(await stateOf(text, changed));
    const role = panel.querySelector('[data-path="reasonings[0].premises[5].role"] select');
    expect(role?.textContent).toContain("assumption (not admitted)");
    expect(role?.textContent).toContain("definition");
  });

  it("leaves a field with no declaration alone", async () => {
    const panel = renderPanel(
      await stateOf(
        text,
        schema.replace(
          /                x-unit-choices:[\s\S]*?                posit: \[assumption\]\n/,
          "",
        ),
      ),
    );
    expect(panel.querySelector('[data-path="reasonings[0].premises[1]"]')?.textContent).toContain(
      "role",
    );
  });
});

describe("boxes at the top of the form", () => {
  it("lists one line per kind of issue, naming the fields that a click reaches", async () => {
    const reveals: unknown[] = [];
    const container = renderPanel(
      await stateOf("title: open\nstatus: open\ncount: many\n"),
      (path) => reveals.push(path),
    );
    expect(container.querySelector(".ekphrasis-issue-summary-title")?.textContent).toBe(
      "Validation",
    );
    const lines = Array.from(container.querySelectorAll(".ekphrasis-issue-line"), (line) => [
      line.querySelector(".ekphrasis-issue-line-count")?.textContent,
      Array.from(line.querySelectorAll("button"), (button) => button.textContent),
    ]);
    // The required property `ghost` has no field, so it is listed below the lines, with its path.
    expect(lines).toEqual([
      ["3 missing fields", ["title", "status"]],
      ["1 invalid value", ["count"]],
    ]);
    const [, count] = Array.from(container.querySelectorAll<HTMLElement>(".ekphrasis-field-link"));
    count?.click();
    expect(reveals).toEqual([["status"]]);
  });

  it("puts each message after its path, in both boxes", async () => {
    const container = renderPanel(await stateOf("title: open\nstatus: open\n"));
    for (const box of [".ekphrasis-schema-issues", ".ekphrasis-issue-summary"]) {
      const items = Array.from(container.querySelectorAll(`${box} .ekphrasis-path-messages > li`));
      expect(items.length, box).toBeGreaterThan(0);
      for (const item of items) {
        const children = Array.from(item.children, (child) => child.className);
        expect(children).toEqual(["ekphrasis-issue-path", "ekphrasis-issue-message"]);
      }
    }
  });

  it("presents an unresolved research state outside validation", async () => {
    const schema = [
      "type: object",
      "properties:",
      "  grade:",
      "    enum: [pending, pass]",
      "    x-rules:",
      "      - {check: unresolved-value, value: pending}",
    ].join("\n");
    const reveals: unknown[] = [];
    const container = renderPanel(await stateOf("grade: pending\n", schema), (path) =>
      reveals.push(path),
    );
    expect(container.querySelector(".ekphrasis-issue-summary")).toBeNull();
    const research = container.querySelector(".ekphrasis-research-summary");
    expect(research?.querySelector(".ekphrasis-issue-summary-title")?.textContent).toBe(
      "Research state",
    );
    expect(research?.querySelector(".ekphrasis-issue-line-count")?.textContent).toBe(
      "1 unresolved state",
    );
    const grade = research?.querySelector<HTMLButtonElement>(".ekphrasis-field-link");
    expect(grade?.textContent).toBe("grade");
    grade?.click();
    expect(reveals).toEqual([["grade"]]);
  });
});

describe("message of an unbound file", () => {
  it("presents the three binding routes in precedence order", async () => {
    const container = renderPanel(await stateOf(""));
    const text = container.textContent ?? "";
    expect(text).toContain("bind it to a schema by one of three methods:");
    expect(text).not.toContain("ways");
    const [field, modeline, rule] = Array.from(
      container.querySelectorAll(".ekphrasis-message-list > li"),
    );
    expect(field?.textContent).toBe("declare its logical identifier in a top-level _schema field;");
    expect(modeline?.textContent).toBe(
      "write at the top of the file the line # yaml-language-server: $schema=path/to/schema.yaml;",
    );
    expect(rule?.textContent).toBe("add a path rule in the settings of ekphrasis.");
  });

  it("states why a logical contract cannot resolve", () => {
    const container = renderPanel({
      status: "invalid-binding",
      source: "schema-field",
      reference: "vault:record@1",
      reason: "the identifier is absent from the registry",
      schemaPaths: ["schemas.yml"],
    });
    expect(container.textContent).toContain(
      "The logical contract vault:record@1 cannot be resolved because the identifier is absent from the registry.",
    );
  });

  it("names the excluded pattern of a skeleton instead of the binding routes", () => {
    const panel = renderPanel({ status: "unbound", schemaPaths: [], excludedBy: "templates/**" });
    expect(panel.textContent).toContain("This file is excluded from binding");
    expect(panel.textContent).not.toContain("bind it to a schema");
    expect(Array.from(panel.querySelectorAll("code"), (code) => code.textContent)).toEqual([
      "templates/**",
    ]);
  });

  it("displays the code spans of a binding reason as code", () => {
    const field = renderPanel({
      status: "invalid-binding",
      source: "schema-field",
      reference: "vault:record@2",
      reason: "the registry holds another major of `vault:record`",
      schemaPaths: ["schemas.yml"],
    });
    expect(field.textContent).not.toContain("`");
    expect(Array.from(field.querySelectorAll("code"), (code) => code.textContent)).toEqual([
      "vault:record@2",
      "vault:record",
    ]);

    const rule = renderPanel({
      status: "invalid-binding",
      source: "path-rule",
      reference: "schemas/record.schema.yaml",
      reason: "the file `schemas/record.schema.yaml` is absent",
      schemaPaths: ["schemas.yml"],
    });
    expect(rule.textContent).not.toContain("`");
    expect(Array.from(rule.querySelectorAll("code"), (code) => code.textContent)).toContain(
      "schemas/record.schema.yaml",
    );
  });
});
