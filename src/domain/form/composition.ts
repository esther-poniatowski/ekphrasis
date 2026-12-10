/**
 * The keyword `x-composition`: its declaration, read from a schema, and the composition of a text
 * from the template that the declaration names and the values of the record.
 */
import { isJsonObject, type JsonValue } from "../schema/json";
import { evaluatePointer } from "../schema/reference";

/** Selects the parts supplied by the editor's record and its linked template. */
export interface CompositionDeclaration {
  readonly source: string;
  readonly values: string;
  readonly valueId: string;
  readonly valueText: string;
  readonly text: string;
  readonly opening: string;
  readonly closing: string;
  readonly slots: string;
  readonly slotId: string;
  readonly slotRequired: string;
  readonly slotDescription: string;
  readonly copyLabel: string;
}

/** Keys of a declaration that name a field of the record or of the template, or a label. */
const NAME_KEYS = ["source", "values", "valueId", "valueText", "copyLabel"] as const;

/** Keys of a declaration that hold a JSON Pointer into the template or into a slot. */
const POINTER_KEYS = [
  "text",
  "opening",
  "closing",
  "slots",
  "slotId",
  "slotRequired",
  "slotDescription",
] as const;

/**
 * Defects of a value written under the keyword `x-composition`, each in words; empty when the
 * value declares a composition. The form reports each defect at the field that declares it, since
 * `readComposition` reads no declaration from such a value.
 */
export function compositionDefects(raw: JsonValue): string[] {
  if (!isJsonObject(raw)) return ["its value must be a mapping"];
  const defects: string[] = [];
  for (const key of NAME_KEYS) {
    if (!nonempty(raw[key])) defects.push(`\`${key}\` must hold a nonempty string`);
  }
  for (const key of POINTER_KEYS) {
    if (!isPointer(raw[key])) defects.push(`\`${key}\` must hold a JSON Pointer`);
  }
  if (nonempty(raw["source"]) && raw["source"] === raw["values"]) {
    defects.push("`source` and `values` must name different fields");
  }
  if (nonempty(raw["valueId"]) && raw["valueId"] === raw["valueText"]) {
    defects.push("`valueId` and `valueText` must name different fields");
  }
  return defects;
}

/** The declaration written under the keyword `x-composition`; null when the value has a defect. */
export function readComposition(raw: JsonValue | undefined): CompositionDeclaration | null {
  if (raw === undefined || !isJsonObject(raw) || compositionDefects(raw).length > 0) return null;
  const {
    source,
    values,
    valueId,
    valueText,
    text,
    opening,
    closing,
    slots,
    slotId,
    slotRequired,
    slotDescription,
    copyLabel,
  } = raw;
  // compositionDefects has checked each key; the guards narrow the types for the compiler.
  if (
    !nonempty(source) ||
    !nonempty(values) ||
    !nonempty(valueId) ||
    !nonempty(valueText) ||
    !nonempty(copyLabel) ||
    !isPointer(text) ||
    !isPointer(opening) ||
    !isPointer(closing) ||
    !isPointer(slots) ||
    !isPointer(slotId) ||
    !isPointer(slotRequired) ||
    !isPointer(slotDescription)
  )
    return null;
  return {
    source,
    values,
    valueId,
    valueText,
    text,
    opening,
    closing,
    slots,
    slotId,
    slotRequired,
    slotDescription,
    copyLabel,
  };
}

function nonempty(value: JsonValue | undefined): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isPointer(value: JsonValue | undefined): value is string {
  return nonempty(value) && value.startsWith("/") && !/~(?![01])/.test(value);
}

export interface Slot {
  readonly id: string;
  readonly required: boolean;
  readonly description: string;
}

export interface Composition {
  readonly slots: readonly Slot[];
  readonly used: readonly string[];
  readonly template: string;
  readonly tokens: RegExp;
}

export function loadComposition(data: JsonValue, declaration: CompositionDeclaration): Composition {
  const opening = evaluatePointer(data, declaration.opening);
  const closing = evaluatePointer(data, declaration.closing);
  const template = evaluatePointer(data, declaration.text);
  const rows = evaluatePointer(data, declaration.slots);
  if (
    !nonempty(opening) ||
    !nonempty(closing) ||
    typeof template !== "string" ||
    !Array.isArray(rows)
  ) {
    throw new Error("The linked template does not supply text, delimiters and slots.");
  }
  const slots = new Map<string, Slot>();
  for (const row of rows as readonly JsonValue[]) {
    const id = evaluatePointer(row, declaration.slotId);
    const required = evaluatePointer(row, declaration.slotRequired);
    const description = evaluatePointer(row, declaration.slotDescription);
    if (
      !nonempty(id) ||
      typeof required !== "boolean" ||
      typeof description !== "string" ||
      slots.has(id) ||
      id.includes(opening) ||
      id.includes(closing) ||
      /\r|\n/.test(id)
    ) {
      throw new Error("The linked template has an invalid or duplicate slot.");
    }
    slots.set(id, { id, required, description });
  }
  const open = escapeRegex(opening);
  const close = escapeRegex(closing);
  const marker = `${open}((?:(?!${open}|${close})[^\u000a\u000d])+)${close}`;
  // A standalone empty slot consumes its own line and one following blank line.
  const tokens = new RegExp(
    `^([ \t]*)${marker}([ \t]*(?:\\r?\\n(?:[ \t]*\\r?\\n)?|$))|${marker}|${open}|${close}`,
    "gm",
  );
  const used = new Set<string>();
  for (const match of template.matchAll(tokens)) {
    const id = match[2] ?? match[4];
    if (id === undefined) throw new Error("The linked template has an unmatched delimiter.");
    if (!slots.has(id)) throw new Error(`The linked template uses an undeclared slot “${id}”.`);
    used.add(id);
  }
  return { slots: [...slots.values()], used: [...used], template, tokens };
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function compose(
  composition: Composition,
  values: ReadonlyMap<string, string>,
): { text: string; missing: readonly string[] } {
  const required = new Set(
    composition.slots.filter((slot) => slot.required).map((slot) => slot.id),
  );
  const missing = composition.used.filter((id) => required.has(id) && !values.get(id)?.trim());
  const text = composition.template.replace(
    composition.tokens,
    (_match: string, indent?: string, lineId?: string, trailing?: string, inlineId?: string) => {
      const id = lineId ?? inlineId ?? "";
      const value = values.get(id);
      if (!value?.trim()) return "";
      return (indent ?? "") + value + (trailing ?? "");
    },
  );
  return { text, missing };
}
