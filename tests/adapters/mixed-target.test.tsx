// @vitest-environment happy-dom
import { ADDRESSING_ID, TARGET_REFERENCE } from "@anagraphe/read";
import { cleanup, fireEvent, within } from "@testing-library/preact";
import { afterEach, expect, it } from "vitest";
import { parse } from "yaml";
import { MemoryFileSource } from "../support/fixture-vault";
import { element, renderForm } from "../support/rendered-form";

const schema = `
type: object
$defs:
  local:
    $ref: '${TARGET_REFERENCE}'
    required: [id]
    not: {required: [repository]}
  unit:
    $ref: '#/$defs/local'
    required: [unit]
properties:
  proof:
    $ref: '${TARGET_REFERENCE}'
    required: [id]
    not:
      anyOf:
        - required: [repository]
        - required: [unit]
  source:
    anyOf:
      - type: 'null'
      - $ref: '#/$defs/local'
  symbols:
    type: array
    items:
      anyOf:
        - type: string
        - $ref: '#/$defs/unit'
      x-target-contract: ['example:system@1']
  pointer:
    x-kind: markdown-line
    anyOf:
      - type: [string, 'null']
      - $ref: '#/$defs/local'
  label:
    anyOf:
      - $ref: '#/$defs/unit'
      - {type: string, x-kind: label}
  other:
    type: object
    properties: {a: {type: string}, b: {type: string}}
    not: {required: [a, b]}
`;

const files = new MemoryFileSource({
  "record.yml": schema,
  "addressing.json": JSON.stringify({
    $id: ADDRESSING_ID,
    $defs: {
      target: {
        type: "object",
        properties: {
          repository: { type: "string" },
          id: { type: "string" },
          unit: { type: "string" },
        },
      },
    },
  }),
  "registry.yml": `_schema: kleisis:schema-registry@2
schemas: {}
resources:
  '${ADDRESSING_ID}': addressing.json
`,
});

function open(text: string) {
  return renderForm(
    files,
    [{ pattern: "*.yml", schema: "record.yml" }],
    "sample.yml",
    text,
    true,
    { schemaRegistry: "registry.yml" },
    null,
    () => null,
    () => null,
    undefined,
    (contracts) => ({
      repository: "lab",
      targets: [
        { id: "system", unit: "pop" },
        { id: "system", unit: "res" },
        { id: "system" },
        { id: "system", unit: "pop", repository: "remote" },
        ...(contracts.includes("example:system@1") ? [] : [{ id: "other", unit: "result" }]),
      ],
    }),
  );
}

const row = (container: Element, path: string) =>
  within(element<HTMLElement>(container, `[data-path="${path}"]`));

afterEach(cleanup);

it("hides excluded keys before and after repair, retaining valid choices", async () => {
  const clean = "proof: {id: proof}\nsource: {id: source}\nother: {}\n";
  const { container, session } = await open(
    "proof: {id: proof, repository: remote, unit: invalid}\nsource: {id: source, repository: remote}\nother: {}\n",
  );
  for (const [path, name] of [
    ["proof", "repository"],
    ["proof", "unit"],
    ["source", "repository"],
  ] as const) {
    fireEvent.click(
      row(container, path).getByRole("button", { name: new RegExp("Remove .*" + name, "i") }),
    );
  }
  expect(parse(session.text)).toEqual(parse(clean));
  for (const panel of [container, (await open(session.text)).container]) {
    expect(row(panel, "proof").queryByRole("combobox")).toBeNull();
    expect(row(panel, "source").queryByRole("option", { name: /repository/i })).toBeNull();
    expect(row(panel, "source").getByRole("option", { name: /unit/i })).toBeTruthy();
    expect(row(panel, "other").getByRole("option", { name: "a" })).toBeTruthy();
    expect(row(panel, "other").getByRole("option", { name: "b" })).toBeTruthy();
  }
});

it.each([
  ["symbols[0]", "symbols: [{id: system, unit: pop}, {id: system, unit: res}]\n", "pop"],
  ["pointer", "pointer: {id: system, unit: pop}\n", "a **source** for this term"],
] as const)("switches %s between its saved address and text", async (path, text, value) => {
  const { container, session } = await open(text);
  const field = row(container, path);
  fireEvent.click(field.getByRole("button", { name: "Text" }));
  expect(session.text).toBe(text);
  fireEvent.click(field.getByRole("button", { name: "Address" }));
  expect(field.getByRole("textbox")).toHaveProperty("value", "system#pop");
  fireEvent.click(field.getByRole("button", { name: "Text" }));
  const input = field.getByRole("textbox");
  fireEvent.focus(input);
  fireEvent.input(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.blur(input);
  const saved: unknown = parse(session.text);
  if (path === "pointer") expect(saved).toEqual({ pointer: value });
  else expect(saved).toEqual({ symbols: [value, { id: "system", unit: "res" }] });
  const reopened = await open(session.text);
  const current = row(reopened.container, path);
  if (path === "pointer") expect(current.getByText(value).dataset.kind).toBe("markdown-line");
  else expect(current.getByRole("textbox")).toHaveProperty("value", value);
  fireEvent.click(current.getByRole("button", { name: "Address" }));
  fireEvent.focus(current.getByRole("textbox"));
  expect(current.queryByRole("button", { name: /remote/ })).toBeNull();
  if (path === "pointer") expect(current.getByRole("button", { name: "system" })).toBeTruthy();
  else {
    expect(current.queryByRole("button", { name: "system" })).toBeNull();
    expect(current.queryByRole("button", { name: "other#result" })).toBeNull();
  }
  fireEvent.click(current.getByRole("button", { name: "system#pop" }));
  expect(parse(reopened.session.text)).toEqual(parse(text));
  const result = await open(reopened.session.text);
  expect(row(result.container, path).getByRole("textbox")).toHaveProperty("value", "system#pop");
});

it("refuses a typed address outside the admitted components or contracts", async () => {
  const text = "symbols: [pop]\n";
  const { container, session } = await open(text);
  const field = row(container, "symbols[0]");
  fireEvent.click(field.getByRole("button", { name: "Address" }));
  const input = field.getByRole("textbox");
  fireEvent.focus(input);
  for (const value of ["system", "remote / system#pop", "other#result"]) {
    fireEvent.input(input, { target: { value } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(session.text).toBe(text);
  }
});

it("saves the local address without a repository when the schema forbids the key", async () => {
  const { container, session } = await open("symbols: [pop]\n");
  const field = row(container, "symbols[0]");
  fireEvent.click(field.getByRole("button", { name: "Address" }));
  const input = field.getByRole("textbox");
  fireEvent.focus(input);
  fireEvent.input(input, { target: { value: "lab / system#pop" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(parse(session.text)).toEqual({ symbols: [{ id: "system", unit: "pop" }] });
});

it("checks the string branch with its own control rules", async () => {
  const { session } = await open("label: two words\n");
  expect(session.snapshot.form?.report.issues).toContainEqual(
    expect.objectContaining({ id: "label", checker: "label" }),
  );
});
