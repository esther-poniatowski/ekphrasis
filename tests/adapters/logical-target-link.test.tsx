// @vitest-environment happy-dom
import { ADDRESSING_ID, TARGET_REFERENCE } from "@anagraphe/read";
import { cleanup, fireEvent, waitFor, within } from "@testing-library/preact";
import { afterEach, expect, it } from "vitest";
import { parse } from "yaml";
import { CustomCheckerService, type TargetLookup } from "../../src/application";
import { MemoryFileSource } from "../support/fixture-vault";
import { parseTargetLabel } from "../../src/adapters/obsidian/ui/controls/target-text";
import { renderForm } from "../support/rendered-form";

const SCHEMA = [
  "type: object",
  "properties:",
  "  entries:",
  "    type: array",
  "    items:",
  "      allOf:",
  "        - $ref: '" + TARGET_REFERENCE + "'",
  "      required: [id]",
  "  source: { $ref: '" + TARGET_REFERENCE + "', x-target-link-label: Open message }",
  "  selection:",
  "    $ref: '" + TARGET_REFERENCE + "'",
  "    required: [id, unit]",
  "    x-kind: target-reference",
  "    x-target-contract: ['example:thread@1']",
  "  claims:",
  "    type: array",
  "    x-kind: records",
  "    items:",
  "      type: object",
  "      required: [claim]",
  "      properties:",
  "        claim:",
  "          $ref: '" + TARGET_REFERENCE + "'",
  "          required: [id, unit]",
  "          x-kind: target-reference",
  "          x-target-contract: ['example:thread@1']",
  "  ordinary:",
  "    type: object",
  "    properties: { id: { type: string } }",
].join("\n");
const ADDRESSING = JSON.stringify({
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
});
const TEXT = [
  "entries:",
  "  - { id: call }",
  "  - { id: call, unit: estimate-variance }",
  "  - { id: call, unit: absent }",
  "source: { id: call, unit: estimate-variance }",
  "selection: { id: call, unit: estimate-variance }",
  "claims: []",
  "ordinary: { id: call }",
  "",
].join("\n");
const targets: TargetLookup = (target) => {
  const path = "conversations/call.yml";
  if (target.unit === "absent") return { status: "unknown-unit", path, unit: target.unit };
  return { status: "found", path, subpath: target.unit === undefined ? "" : "#moves[27]" };
};

afterEach(cleanup);

function show(
  lookup: TargetLookup,
  checkers: CustomCheckerService | null = null,
  schema = SCHEMA,
  text = TEXT,
) {
  return renderForm(
    new MemoryFileSource({
      "thread.schema.yml": schema,
      "addressing.schema.yml": ADDRESSING,
      "registry.yml":
        "schema_version: 2\nschemas: {}\nresources:\n  '" +
        ADDRESSING_ID +
        "': addressing.schema.yml\n",
    }),
    [{ pattern: "*.yml", schema: "thread.schema.yml" }],
    "thread.yml",
    text,
    true,
    { schemaRegistry: "registry.yml" },
    checkers,
    () => null,
    lookup,
    undefined,
    (contracts, scopes) => ({
      repository: "lab",
      targets: [
        { contract: "example:thread@1", id: "call", unit: "result" },
        { contract: "example:thread@1", id: "other", unit: "result" },
        { contract: "example:report@1", id: "report", unit: "result" },
      ]
        .filter(
          ({ contract, id }) =>
            contracts.includes(contract) &&
            !scopes?.some(
              (scope) => scope.contracts.includes(contract) && !scope.records.includes(id),
            ),
        )
        .map(({ id, unit }) => ({ id, unit })),
    }),
  );
}

it.each(["call", "other", ""])(
  "limits only the named contract to the selected record %s",
  async (id) => {
    const schema = SCHEMA.replace(
      "    x-target-contract: ['example:thread@1']",
      "    x-target-contract: ['example:thread@1', 'example:report@1']\n    x-target-records: {'example:thread@1': source}",
    );
    const text = TEXT.replace(
      "source: { id: call, unit: estimate-variance }",
      id ? "source: { id: " + id + " }" : "source:",
    );
    const { container, session } = await show(targets, null, schema, text);
    const field = within(container.querySelector('[data-path="selection"]') as HTMLElement);
    const input = field.getByLabelText("Select selection");
    fireEvent.focus(input);
    const excluded = id === "call" ? "other" : "call";
    expect(field.queryByRole("button", { name: excluded + "#result" })).toBeNull();
    if (id) expect(field.getByRole("button", { name: id + "#result" })).toBeTruthy();
    else expect(field.queryByRole("button", { name: "other#result" })).toBeNull();
    expect(field.getByRole("button", { name: "report#result" })).toBeTruthy();
    for (const value of [excluded + "#result", "foreign / call#result"]) {
      fireEvent.input(input, { target: { value } });
      fireEvent.keyDown(input, { key: "Enter" });
      expect(session.text).toBe(text);
      expect(field.getByRole("status").textContent).toContain("outside");
    }
  },
);

it("offers only units in the declared collections and rejects typed alternatives", async () => {
  const schema = SCHEMA.replace(
    "    x-target-contract: ['example:thread@1']",
    "    x-target-contract: ['example:thread@1']\n    x-target-collections: {'example:thread@1': [summaries]}",
  );
  const lookup: TargetLookup = ({ id }) => ({
    status: "found",
    path: id + ".yml",
    subpath: "#result",
    unit: {
      contract: "example:thread@1",
      collection: id === "call" ? "summaries" : "messages",
      fields: {},
    },
  });
  const { container, session } = await show(lookup, null, schema);
  const field = within(container.querySelector('[data-path="selection"]') as HTMLElement);
  const input = field.getByLabelText("Select selection");
  fireEvent.focus(input);
  expect(field.queryByRole("button", { name: "other#result" })).toBeNull();
  expect(field.getByRole("button", { name: "call#result" })).toBeTruthy();
  fireEvent.input(input, { target: { value: "other#result" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(session.text).toBe(TEXT);
  expect(field.getByRole("status").textContent).toContain("collection");
  expect(field.queryByText(/No matching claim/)).toBeNull();
  fireEvent.input(input, { target: { value: "call#result" } });
  fireEvent.click(field.getByRole("button", { name: "call#result" }));
  await waitFor(() =>
    expect(parse(session.text)).toMatchObject({ selection: { id: "call", unit: "result" } }),
  );
});

it("renders an array of record addresses as individual selectors", async () => {
  const schema = SCHEMA.replace(
    "      required: [id]",
    "      required: [id]\n      x-kind: target-reference\n      x-target-contract: ['example:thread@1']",
  );
  const { container } = await show(targets, null, schema);
  const field = within(container.querySelector('[data-path="entries"]') as HTMLElement);
  expect(field.getByRole("textbox", { name: "Select #1" })).toBeTruthy();
  expect(field.queryByRole("table")).toBeNull();
});

it.each([
  ["call#result", "call#result"],
  ["lab / call#result", "call#result"],
  ["call#result", "lab / call#result"],
  ["lab / call#result", "lab / call#result"],
])("matches the permitted address %s when selecting %s", async (allowed, typed) => {
  const schema = SCHEMA.replace(
    "    $ref: '" + TARGET_REFERENCE + "'\n    required: [id, unit]",
    "    anyOf: [{type: 'null'}, {$ref: '" +
      TARGET_REFERENCE +
      "', required: [id, unit]}]\n" +
      "    x-rules: [{check: scope, choices: true, source: evidence}]",
  );
  const checkers = new CustomCheckerService(
    () => [{ name: "scope", module: "test", function: "scope" }],
    () => ({
      call: ({ path, arguments: args }) => {
        expect(args.source).toBe("evidence");
        return Promise.resolve([
          {
            kind: "context",
            path,
            label: "Selection",
            value: "",
            choice_scope: {
              contracts: [],
              records: ["call"],
              targets: [parseTargetLabel(allowed)!],
            },
          },
        ]);
      },
      close: async () => {},
      restart: async () => {},
    }),
    (path) => path,
  );
  const text = TEXT.replace("selection: { id: call, unit: estimate-variance }", "selection: null");
  const { container, session } = await show(targets, checkers, schema, text);
  const field = within(container.querySelector('[data-path="selection"]') as HTMLElement);
  const input = field.getByLabelText("Select selection");
  fireEvent.focus(input);
  await field.findByRole("button", { name: "call#result" });
  expect(field.queryByRole("button", { name: "other#result" })).toBeNull();
  for (const value of ["other / call#result", "call#excluded"]) {
    fireEvent.input(input, { target: { value } });
    expect(field.queryByRole("button", { name: "call#result" })).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(session.text).toBe(text);
    expect(field.getByRole("status").textContent).toContain("outside");
  }
  fireEvent.input(input, { target: { value: typed } });
  expect(field.getByRole("button", { name: "call#result" })).toBeTruthy();
  fireEvent.keyDown(input, { key: "Enter" });
  const saved: unknown = parse(session.text);
  expect(saved).toMatchObject({ selection: { id: "call", unit: "result" } });
  expect(session.text).not.toContain("repository:");
  expect(field.getByRole("link", { name: "Open · unit result in call" })).toBeTruthy();
});

it("keeps a restricted selector closed when its checker is missing", async () => {
  const schema = SCHEMA.replace(
    "    x-kind: target-reference",
    "    x-kind: target-reference\n    x-rules: [{check: scope, choices: true}]",
  );
  const { container, session } = await show(targets, null, schema);
  const field = within(container.querySelector('[data-path="selection"]') as HTMLElement);
  const input = field.getByLabelText("Select selection");
  fireEvent.focus(input);
  expect(field.queryByRole("button", { name: "call#result" })).toBeNull();
  fireEvent.input(input, { target: { value: "call#result" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(session.text).toBe(TEXT);
});

it("rejects a typed unit outside the permitted records", async () => {
  const checkers = new CustomCheckerService(
    () => [{ name: "scope", module: "test", function: "scope", schemas: ["*"] }],
    () => ({
      call: () =>
        Promise.resolve([
          {
            kind: "context",
            path: "selection",
            label: "Set",
            value: "call",
            choice_scope: { contracts: ["example:thread@1"], records: ["call"] },
          },
        ]),
      close: async () => {},
      restart: async () => {},
    }),
    (path) => path,
  );
  const { container, session } = await show(targets, checkers);
  const field = container.querySelector('[data-path="selection"]') as HTMLElement;
  const input = within(field).getByLabelText("Select selection");
  fireEvent.focus(input);
  fireEvent.input(input, { target: { value: "other#result" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(session.text).toBe(TEXT);
  expect(within(field).getByRole("status").textContent).toContain("outside");
});

it("opens a checker-supplied link at the selected field without editing YAML", async () => {
  const checkers = new CustomCheckerService(
    () => [{ name: "links", module: "test", function: "links", schemas: ["*"] }],
    () => ({
      call: () =>
        Promise.resolve([
          {
            kind: "context",
            path: "selection",
            label: "Related",
            value: "Evidence",
            target: { id: "call", unit: "result" },
          },
          {
            kind: "context",
            path: "selection",
            label: "Related",
            value: "Second",
            target: { id: "call", unit: "second" },
          },
        ]),
      close: async () => {},
      restart: async () => {},
    }),
    (path) => path,
  );
  const { container, follows, session } = await show(targets, checkers);
  const field = container.querySelector('[data-path="selection"]') as HTMLElement;
  expect(within(field).getAllByText("Related")).toHaveLength(1);
  expect(within(field).getByRole("link", { name: "Second · unit second in call" })).toBeTruthy();
  fireEvent.click(within(field).getByRole("link", { name: "Evidence · unit result in call" }));
  expect(follows).toEqual([{ href: "conversations/call.yml#moves[27]", newLeaf: false }]);
  expect(session.text).toBe(TEXT);
});

it("follows a record and a move from table rows without editing YAML", async () => {
  const { container, follows, session } = await show(targets);
  const table = within(container as HTMLElement).getByRole("table");

  const record = within(table).getByRole("link", { name: "Open · record call" });
  expect(record.textContent).toBe("Open");
  fireEvent.click(record);
  fireEvent.click(
    within(table).getByRole("link", { name: "Open · unit estimate-variance in call" }),
    { metaKey: true },
  );

  expect(follows).toEqual([
    { href: "conversations/call.yml", newLeaf: false },
    { href: "conversations/call.yml#moves[27]", newLeaf: true },
  ]);
  expect(session.text).toBe(TEXT);
});

it("links a target in a group and reports an unresolved unit without opening it", async () => {
  const { container, follows } = await show(targets);
  const table = within(container as HTMLElement).getByRole("table");
  expect(
    within(table).getByLabelText("The record conversations/call.yml holds no unit absent."),
  ).toBeTruthy();
  expect(within(table).getAllByRole("link")).toHaveLength(2);
  const source = container.querySelector('[data-path="source"]') as HTMLElement;
  const link = within(source).getByRole("link", { name: /Open message · unit estimate/ });
  expect(link.textContent).toBe("Open message");
  fireEvent.click(link);
  expect(follows).toEqual([{ href: "conversations/call.yml#moves[27]", newLeaf: false }]);
  expect(container.querySelector('[data-path="ordinary"] a')).toBeNull();
});

it("keeps the unit link beside a standalone selector", async () => {
  const { container, follows, session } = await show(targets);
  const field = container.querySelector('[data-path="selection"]') as HTMLElement;
  expect(within(field).getByLabelText("Select selection")).toBeTruthy();
  fireEvent.click(
    within(field).getByRole("link", { name: "Open · unit estimate-variance in call" }),
  );
  expect(follows).toEqual([{ href: "conversations/call.yml#moves[27]", newLeaf: false }]);
  expect(session.text).toBe(TEXT);
});

it("selects an external unit using the contracts of the standalone target", async () => {
  const { container, session } = await show(targets);
  const field = container.querySelector('[data-path="selection"]') as HTMLElement;
  fireEvent.focus(within(field).getByLabelText("Select selection"));
  fireEvent.click(within(field).getByRole("button", { name: "call#result" }));
  expect(session.text).toContain("selection: {id: call, unit: result}");
  expect(within(field).getByRole("link", { name: "Open · unit result in call" })).toBeTruthy();
});

it("checks a draft row before offering choices, without writing the empty row", async () => {
  const checkers = new CustomCheckerService(
    () => [{ name: "scope", module: "test", function: "scope", schemas: ["*"] }],
    () => ({
      call: ({ instance }) => {
        const { claims } = instance as { claims: { claim?: { id: string } }[] };
        return Promise.resolve(
          claims.flatMap((row, index) => {
            const path = `claims[${index}].claim`;
            const id = index === 0 ? "call" : "other";
            return [
              {
                kind: "context" as const,
                path,
                label: "Set",
                value: id,
                choice_scope: { contracts: ["example:thread@1"], records: [id] },
              },
              ...(row.claim
                ? [
                    {
                      kind: "context" as const,
                      path,
                      label: "Support",
                      value: "Reason",
                      target: { id, unit: "proof" },
                    },
                  ]
                : []),
            ];
          }),
        );
      },
      close: async () => {},
      restart: async () => {},
    }),
    (path) => path,
  );
  const { container, session } = await show(targets, checkers);
  const list = within(container.querySelector('[data-path="claims"]') as HTMLElement);
  for (const [index, id] of ["call", "other"].entries()) {
    const before = session.text;
    fireEvent.click(list.getByRole("button", { name: /Add an item/ }));
    const input = list.getAllByLabelText("Select claim")[index]!;
    fireEvent.focus(input);
    expect(list.queryByRole("button", { name: /#result$/ })).toBeNull();
    fireEvent.input(input, { target: { value: "foreign#result" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(session.text).toBe(before);
    fireEvent.input(input, { target: { value: "" } });
    const choice = await list.findByRole("button", { name: id + "#result" });
    expect(list.getAllByRole("button", { name: /#result$/ })).toEqual([choice]);
    expect(session.text).toBe(before);
    fireEvent.click(choice);
    await session.refresh("thread.yml");
    await waitFor(() =>
      expect(list.getByRole("link", { name: `Reason · unit proof in ${id}` })).toBeTruthy(),
    );
  }
});

it("commits a new row on the first click when the button does not take focus", async () => {
  const { container, session } = await show(targets);
  const list = within(container.querySelector('[data-path="claims"]') as HTMLElement);
  fireEvent.click(list.getByRole("button", { name: /Add an item/ }));
  const input = list.getByLabelText("Select claim");
  fireEvent.focus(input);
  const choice = list.getByRole("button", { name: "call#result" });

  // A mouse press can blur the input without moving focus to the button.
  if (fireEvent.mouseDown(choice, { cancelable: true })) {
    fireEvent.focusOut(input, { relatedTarget: null });
  }
  if (choice.isConnected) fireEvent.click(choice);

  expect(session.text).toContain("unit: result");
  expect(list.getByRole("link", { name: "Open · unit result in call" })).toBeTruthy();
});
