// @vitest-environment happy-dom
/**
 * Selector of absent optional fields under the conditions of the schema: it offers a field only
 * while the schema, or a rule `forbidden-when`, lets it hold a value under the current record.
 */
import { cleanup, fireEvent } from "@testing-library/preact";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryFileSource } from "../support/fixture-vault";
import { element, renderForm } from "../support/rendered-form";

const EXCLUDED = "This field must stay unfilled, since the schema admits no value here.";

const RECORD = `
type: object
properties:
  status: { type: string, enum: [open, confirmed], title: Status }
  findings: { type: string, title: Findings }
  reason: { type: string, title: Reason }
allOf:
  - if: { required: [status], properties: { status: { const: confirmed } } }
    else: { properties: { findings: false } }
`;

const RULE = `
type: object
x-rules:
  - check: forbidden-when
    field: bounds
    when: { field: aim, equals: description }
properties:
  aim: { enum: [description, prediction], title: Aim }
  bounds:
    type: object
    title: Bounds
    properties:
      lower: { type: number, title: Lower }
  note: { type: string, title: Note }
`;

afterEach(cleanup);

const render = (schema: string, text: string) =>
  renderForm(
    new MemoryFileSource({ "s.yaml": schema }),
    [{ pattern: "*.yml", schema: "s.yaml" }],
    "record.yml",
    text,
  );

const field = (container: Element, path: string): Element | null =>
  container.querySelector(`[data-path="${path}"]`);

/** Labels offered by the selector of the mapping named `parent`, or of the root. */
function offered(container: Element, parent?: string): string[] {
  const label =
    parent === undefined ? "Add an optional field" : `Add an optional field to ${parent}`;
  const select = container.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
  return select === null
    ? []
    : Array.from(select.options, (option) => option.textContent ?? "").slice(1);
}

function choose(container: Element, path: string, option: string): void {
  const select = element<HTMLSelectElement>(container, `[data-path="${path}"] select`);
  const chosen = Array.from(select.options).find((item) => item.textContent === option);
  fireEvent.change(select, { target: { value: chosen?.value } });
}

function type(container: Element, path: string, text: string): void {
  const input = element<HTMLTextAreaElement>(container, `[data-path="${path}"] textarea`);
  fireEvent.focus(input);
  fireEvent.input(input, { target: { value: text } });
  fireEvent.blur(input);
}

function reveal(container: Element, path: string): void {
  const select = element(container, 'select[aria-label="Add an optional field"]');
  fireEvent.change(select, { target: { value: path } });
}

describe("selector under the conditions of the schema", () => {
  it("follows each edit of the field that the condition reads", async () => {
    const { container } = await render(RECORD, "status: open\n");
    expect(offered(container)).toEqual(["Reason"]);
    choose(container, "status", "confirmed");
    expect(offered(container)).toEqual(["Findings", "Reason"]);
    choose(container, "status", "open");
    expect(offered(container)).toEqual(["Reason"]);
  });

  it("drops a field once its filled sibling excludes it", async () => {
    const schema = `
type: object
properties:
  findings: { type: string, title: Findings }
  reason: { type: string, title: Reason }
if: { required: [findings] }
then: { properties: { reason: false } }
`;
    const { container } = await render(schema, "{}\n");
    expect(offered(container)).toEqual(["Findings", "Reason"]);
    reveal(container, "findings");
    expect(offered(container)).toEqual(["Reason"]);
    type(container, "findings", "wrong-sign");
    expect(offered(container)).toEqual([]);
    type(container, "findings", "");
    expect(offered(container)).toEqual(["Reason"]);
  });

  it("applies to each item of a sequence on its own", async () => {
    const schema = `
type: object
properties:
  concerns:
    type: array
    x-kind: records
    title: Concerns
    items:${RECORD.replace(/\n/g, "\n      ")}
`;
    const { container } = await render(
      schema,
      "concerns:\n  - status: open\n  - status: confirmed\n",
    );
    expect(offered(container, "#1")).toEqual(["Reason"]);
    expect(offered(container, "#2")).toEqual(["Findings", "Reason"]);
  });

  it("keeps a filled field that becomes excluded, with its message, its control and its removal", async () => {
    const { container, session } = await render(
      RECORD,
      "status: confirmed\nfindings: wrong-sign\n",
    );
    choose(container, "status", "open");
    expect(element(container, '[data-path="findings"]').textContent).toContain(EXCLUDED);
    type(container, "findings", "lost-factor");
    expect(session.text).toBe("status: open\nfindings: lost-factor\n");
    fireEvent.click(element(container, 'button[aria-label="Remove Findings"]'));
    expect(session.text).toBe("status: open\n");
    expect(field(container, "findings")).toBeNull();
    expect(offered(container)).toEqual(["Reason"]);
  });

  it("keeps a revealed draft that becomes excluded, until it is discarded", async () => {
    const { container, session } = await render(RECORD, "status: confirmed\n");
    reveal(container, "findings");
    choose(container, "status", "open");
    expect(field(container, "findings")).not.toBeNull();
    fireEvent.click(element(container, 'button[aria-label="Discard Findings"]'));
    expect(field(container, "findings")).toBeNull();
    expect(offered(container)).toEqual(["Reason"]);
    expect(session.text).toBe("status: open\n");
  });

  it("offers no field in a read-only form", async () => {
    const { container } = await render(`readOnly: true\n${RECORD}`, "status: confirmed\n");
    expect(container.querySelector(".ekphrasis-optional-field-adder")).toBeNull();
  });
});

describe("selector under the rule forbidden-when", () => {
  it("offers the field only while the rule does not forbid it", async () => {
    const { container } = await render(RULE, "aim: description\n");
    expect(offered(container)).toEqual(["Note"]);
    choose(container, "aim", "prediction");
    expect(offered(container)).toEqual(["Bounds", "Note"]);
  });

  it("offers no field inside a revealed group that the rule forbids, which keeps its note", async () => {
    const { container } = await render(RULE, "aim: prediction\n");
    reveal(container, "bounds");
    expect(offered(container, "Bounds")).toEqual(["Lower"]);
    choose(container, "aim", "description");
    expect(offered(container, "Bounds")).toEqual([]);
    expect(element(container, '[data-path="bounds"]').textContent).toContain(
      "This field stays unfilled while aim equals description.",
    );
  });
});
