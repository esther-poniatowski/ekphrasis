import type { JsonValue } from "../schema/json";
import type { ChoiceOption } from "./kinds";

/**
 * Label of a declared property without a title: its key, with underscores and hyphens read as
 * spaces (`empty_hint` → `empty hint`). The keys of a mapping admitted by a pattern are data,
 * such as identifiers, so they keep their written form.
 */
export function propertyLabel(key: string, title: string | null): string {
  if (title !== null) return title;
  const label = key.replace(/[_-]+/g, " ").trim();
  return label === "" ? key : label;
}

/** Text displayed for `value`; the null value displays as an empty control. */
export function formatScalar(value: JsonValue): string {
  if (value === null) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

/** Label of an admitted value: its title followed by the value, or the value alone. */
export function optionLabel(option: ChoiceOption): string {
  const value = optionText(option);
  return option.title === null || option.title === value ? value : `${option.title} (${value})`;
}

export function checklistLabel(option: ChoiceOption): string {
  return option.title ?? optionText(option);
}

/** Keep the YAML string "null" distinguishable from the null option. */
function optionText(option: ChoiceOption): string {
  if (option.value === null) return "null";
  if (option.value === "null") return '"null"';
  return formatScalar(option.value);
}

/** Title of the alternative at position `index`, or its position when it has no title. */
export function alternativeTitle(title: string | null, index: number): string {
  return title ?? `Alternative ${index + 1}`;
}
