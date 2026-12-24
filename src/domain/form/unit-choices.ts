import {
  isJsonObject,
  isJsonScalar,
  jsonEquals,
  type JsonScalar,
  type JsonValue,
} from "../schema/json";
import type { ChoiceOption } from "./kinds";

export interface UnitChoices {
  readonly reference: string;
  readonly sources: readonly UnitSource[];
  readonly byKind: ReadonlyMap<string, readonly JsonScalar[]>;
}

interface UnitSource {
  readonly contract: string;
  readonly collection: string;
  readonly field?: string;
  readonly value?: string;
}

/** Interpret the annotation on a choice field. Each source reads a property or supplies a constant. */
export function readUnitChoices(
  raw: JsonValue,
  options: readonly ChoiceOption[],
): UnitChoices | null {
  if (
    !isJsonObject(raw) ||
    typeof raw.reference !== "string" ||
    !raw.reference.trim() ||
    !Array.isArray(raw.sources) ||
    raw.sources.length === 0 ||
    !isJsonObject(raw.by_kind)
  )
    return null;
  const sources: UnitSource[] = [];
  for (const source of raw.sources as readonly JsonValue[]) {
    if (
      !isJsonObject(source) ||
      typeof source.contract !== "string" ||
      !source.contract.trim() ||
      typeof source.collection !== "string" ||
      !source.collection.trim() ||
      sources.some((s) => s.contract === source.contract && s.collection === source.collection)
    )
      return null;
    const { contract, collection, field, value } = source;
    if (typeof field === "string" && field.trim() && value === undefined)
      sources.push({ contract, collection, field });
    else if (typeof value === "string" && value.trim() && field === undefined)
      sources.push({ contract, collection, value });
    else return null;
  }
  const byKind = new Map<string, readonly JsonScalar[]>();
  for (const [kind, values] of Object.entries(raw.by_kind)) {
    if (
      !Array.isArray(values) ||
      !values.every(isJsonScalar) ||
      !values.every((v) => options.some((option) => jsonEquals(option.value, v)))
    )
      return null;
    byKind.set(kind, values);
  }
  return { reference: raw.reference, sources, byKind };
}
