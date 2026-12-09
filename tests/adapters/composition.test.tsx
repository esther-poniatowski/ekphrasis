// @vitest-environment happy-dom
import { cleanup, fireEvent, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { MemoryFileSource } from "../support/fixture-vault";
import { renderForm } from "../support/rendered-form";

const schema = {
  type: "object",
  "x-composition": {
    source: "layout",
    values: "parts",
    valueId: "name",
    valueText: "text",
    text: "/document/text",
    opening: "/open",
    closing: "/close",
    slots: "/inputs",
    slotId: "/name",
    slotRequired: "/needed",
    slotDescription: "/guidance",
    copyLabel: "Copy text",
  },
  required: ["layout", "parts"],
  properties: {
    layout: { type: "string" },
    parts: {
      type: "array",
      "x-kind": "records",
      items: {
        type: "object",
        required: ["name", "text"],
        properties: {
          name: { type: "string" },
          text: { type: "string", "x-kind": "markdown" },
        },
      },
    },
  },
};
const template = {
  open: "<<",
  close: ">>",
  document: { text: "Title <<title>>\n\n<<annotation>>\n\nEnd <<title>>." },
  inputs: [
    { name: "annotation", needed: false, guidance: "optional note" },
    { name: "title", needed: true, guidance: "document title" },
    { name: "label", needed: true, guidance: "a slot used in another output" },
  ],
};

beforeEach(() => vi.stubGlobal("ClipboardItem", undefined));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function show(text: string, document = template) {
  return renderForm(
    new MemoryFileSource({ "plan.schema.json": JSON.stringify(schema) }),
    [{ pattern: "*.yml", schema: "plan.schema.json" }],
    "plan.yml",
    text,
    true,
    {},
    null,
    undefined,
    undefined,
    () => Promise.resolve(document),
  );
}

it("edits named slots through the form, skips an unused slot and copies the assembled text", async () => {
  const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const saved = "layout: '[Layout](layout.yml)'\n# retain comment\n";
  const { container, session } = await show(saved);
  const form = within(container as HTMLElement);
  const title = await form.findByRole("textbox", { name: /^title/ });
  const button = form.getByRole<HTMLButtonElement>("button", { name: "Copy text" });
  expect(button.disabled).toBe(true);
  fireEvent.input(title, { target: { value: "A <<literal>> title" } });
  fireEvent.blur(title);
  expect(parse(session.text)).toMatchObject({
    parts: [{ name: "title", text: "A <<literal>> title" }],
  });
  expect(session.text).toContain("# retain comment");
  expect(button.disabled).toBe(false);
  fireEvent.click(button);
  await waitFor(() =>
    expect(write).toHaveBeenCalledWith("Title A <<literal>> title\n\nEnd A <<literal>> title."),
  );
  await form.findByText("Copied.");
  expect(button.querySelector("[data-icon]")).toBeNull();
  fireEvent.input(title, { target: { value: "" } });
  fireEvent.blur(title);
  expect(parse(session.text)).toMatchObject({ parts: [] });
  expect(button.disabled).toBe(true);
});

it("refuses an undeclared slot while keeping the ordinary value editor available", async () => {
  const { container } = await show("layout: '[Layout](layout.yml)'\nparts: []\n", {
    ...template,
    document: { text: "Title <<typo>>" },
  });
  const form = within(container as HTMLElement);
  expect((await form.findByRole("alert")).textContent).toContain("undeclared slot");
  expect(form.getByRole("button", { name: /Add an item/ })).toBeDefined();
  expect(form.queryByRole("button", { name: "Copy text" })).toBeNull();
});

it("copies the current draft before it has been saved", async () => {
  const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const { container } = await show("layout: '[Layout](layout.yml)'\nparts: []\n");
  const form = within(container as HTMLElement);
  fireEvent.input(await form.findByRole("textbox", { name: /^title/ }), {
    target: { value: "Just pasted" },
  });
  fireEvent.click(form.getByRole("button", { name: "Copy text" }));
  await waitFor(() => expect(write).toHaveBeenCalledWith("Title Just pasted\n\nEnd Just pasted."));
});

it("copies only the selected field and shows a checkmark after the write", async () => {
  const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const { container } = await show("layout: '[Layout](layout.yml)'\nparts: []\n");
  const form = within(container as HTMLElement);
  fireEvent.input(await form.findByRole("textbox", { name: /^annotation/ }), {
    target: { value: "Only this field" },
  });
  const button = form.getByRole("button", { name: "Copy annotation field" });
  expect(button.querySelector('[data-icon="copy"]')).not.toBeNull();
  fireEvent.click(button);
  await waitFor(() => expect(button.querySelector('[data-icon="check"]')).not.toBeNull());
  expect(write).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledWith("Only this field");
});

it("reports clipboard refusal without showing a checkmark", async () => {
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Clipboard denied."));
  const { container } = await show(
    "layout: '[Layout](layout.yml)'\nparts: [{name: title, text: Example}]\n",
  );
  const form = within(container as HTMLElement);
  const button = await form.findByRole("button", { name: "Copy title field" });
  fireEvent.click(button);
  await form.findByText("Could not copy. Clipboard denied.");
  expect(button.querySelector('[data-icon="check"]')).toBeNull();
});
