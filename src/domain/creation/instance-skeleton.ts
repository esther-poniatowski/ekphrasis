/** Constructs the initial value of a record from its schema. */
import type { JsonObject, JsonValue } from "../schema/json";
import { DEFAULT_BINDING_KEY } from "../schema/binding-key";
import type { SchemaView } from "../schema/schema-view";
import { UnfilledValues } from "../validation/unfilled";

/**
 * Builds a minimal record in schema property order. Defaults are data chosen by the schema and
 * are therefore retained. Every other optional field stays absent. A required field takes its
 * constant or a scalar placeholder. Without either, the key stays absent.
 */
export function instanceSkeleton(
  schema: SchemaView,
  identifier: string,
  bindingKey: string = DEFAULT_BINDING_KEY,
  nullIsValue = false,
): JsonObject {
  const unfilled = new UnfilledValues(schema.unfilledValues, nullIsValue);
  const entries: [string, JsonValue][] = [];
  for (const { key, schema: property } of schema.properties()) {
    if (key === bindingKey) {
      entries.push([key, identifier]);
      continue;
    }
    if (property.defaultValue !== null) {
      entries.push([key, property.defaultValue.value]);
      continue;
    }
    if (!schema.required.has(key)) continue;
    const constant = property.constValue;
    const value =
      constant === null || (constant.value === null && !unfilled.nullIsValue)
        ? unfilled.placeholder
        : constant.value;
    if (value !== undefined) entries.push([key, value]);
  }
  return Object.fromEntries(entries);
}
