import { readTarget } from "@anagraphe/read";
import {
  declaredContract,
  fieldChain,
  instanceValue,
  isJsonObject,
  jsonEquals,
  SchemaView,
  type Field,
  type JsonValue,
} from "../domain";
import type { FormReady } from "./form-service";
import type { TargetLookup } from "./protocols";

/** Resolve the selected unit against the open record or the live index, then narrow the options. */
export function unitOptions(
  form: FormReady,
  targets: TargetLookup,
): (field: Field) => readonly Field[] {
  const { root, bindingKey } = form.model;
  const schema = SchemaView.root(form.schemas);
  const contract = declaredContract(schema, bindingKey);
  const collections = new Map<string, Map<string, JsonValue>>();

  function localUnit(collection: string, id: string): JsonValue | undefined {
    let index = collections.get(collection);
    if (!index) {
      index = new Map();
      collections.set(collection, index);
      const item = schema
        .properties()
        .find((p) => p.key === collection)
        ?.schema.items();
      const identifier = item?.declaredIdentifier;
      const field = fieldChain(root, [collection])?.at(-1);
      const values = field?.node && instanceValue(field.node);
      if (typeof identifier !== "string" || !Array.isArray(values)) return undefined;
      for (const value of values as readonly JsonValue[]) {
        if (!isJsonObject(value)) continue;
        const key = value[identifier];
        if (typeof key === "string") index.set(key, index.has(key) ? null : value);
      }
    }
    return index.get(id);
  }

  return (field) => {
    const admitted = form.report.choices.get(field.id);
    if (admitted && field.kind === "choices" && field.next?.kind === "choice") {
      const offered =
        field.next.options.length ||
        !field.rules.some((rule) => isJsonObject(rule) && Array.isArray(rule.linked))
          ? field.next.options
          : [...admitted].map((value) => ({ value, title: null, description: null }));
      const options = offered.filter(
        ({ value }) => typeof value === "string" && admitted.has(value),
      );
      if (!options.length && !field.node) return [];
      return [{ ...field, next: { ...field.next, options } }];
    }
    if (field.kind !== "choice" || !field.unitChoices) return [field];
    const { reference, sources, byKind } = field.unitChoices;
    const sibling = fieldChain(root, [...field.path.slice(0, -1), reference])?.at(-1);
    const selected = sibling?.node ? instanceValue(sibling.node) : null;
    let kind: JsonValue | undefined;
    if (typeof selected === "string") {
      for (const source of sources) {
        if (source.contract !== contract) continue;
        const unit = localUnit(source.collection, selected);
        if (!isJsonObject(unit)) continue;
        if (kind !== undefined) return field.node === null ? [] : [{ ...field, options: [] }];
        kind = source.field ? unit[source.field] : source.value;
      }
    } else {
      const address = readTarget(selected);
      const destination = address.ok ? targets(address.target) : null;
      const unit = destination?.status === "found" ? destination.unit : undefined;
      const source = sources.find(
        (s) => s.contract === unit?.contract && s.collection === unit.collection,
      );
      if (source && unit) kind = source.field ? unit.fields[source.field] : source.value;
    }
    const allowed = typeof kind === "string" ? (byKind.get(kind) ?? []) : [];
    const options = field.options.filter((option) =>
      allowed.some((value) => jsonEquals(value, option.value)),
    );
    // Keep an incompatible saved value visible and removable after a change of reference.
    return options.length || field.node !== null ? [{ ...field, options }] : [];
  };
}
