/**
 * Walk over the schemas of the fields of a form, independent of any instance: the root, the
 * properties of each group and of its alternatives, the items of each sequence, and the entries
 * admitted by `patternProperties` or `additionalProperties`. The checks of a schema that no
 * instance affects visit each field schema through this walk, once.
 */
import { ANY_ITEM, ANY_KEY, type PatternSegment } from "@anagraphe/read";
import { DEFAULT_BINDING_KEY } from "./binding-key";
import { SchemaView, type PropertySchema } from "./schema-view";

/** Bound on the depth of the walk, so a recursive schema terminates. */
const MAX_DEPTH = 16;

/** Properties declared for a group: its own, then those of the alternatives of its `oneOf`. */
export function displayedProperties(schema: SchemaView): PropertySchema[] {
  return [
    ...schema.properties(),
    ...schema.oneOf().flatMap((alternative) => alternative.properties()),
  ];
}

/**
 * Calls `visit` on each field schema under `root`, with the path of its field, wildcards
 * standing for items and entries. A subschema reached by several paths, such as a shared
 * definition or a recursive one, is visited at the first path only. The optional site check
 * also sees each incoming edge, since a placement can be valid in one parent and invalid in another.
 */
export function walkFieldSchemas(
  root: SchemaView,
  visit: (
    schema: SchemaView,
    path: readonly PatternSegment[],
    ancestors: readonly SchemaView[],
  ) => void,
  bindingKey: string = DEFAULT_BINDING_KEY,
  visitSite?: (
    schema: SchemaView,
    path: readonly PatternSegment[],
    ancestors: readonly SchemaView[],
  ) => void,
): void {
  const visited = new Set<object>();
  const walk = (
    schema: SchemaView,
    path: readonly PatternSegment[],
    ancestors: readonly SchemaView[],
  ): void => {
    const identity = schema.identity;
    if (identity === null || path.length > MAX_DEPTH) return;
    visitSite?.(schema, path, ancestors);
    if (visited.has(identity)) return;
    visited.add(identity);
    visit(schema, path, ancestors);
    const parents = [...ancestors, schema];
    for (const { key, schema: property } of displayedProperties(schema)) {
      if (path.length === 0 && key === bindingKey) continue;
      walk(property, [...path, key], parents);
    }
    const items = schema.items();
    if (items !== null) walk(items, [...path, ANY_ITEM], parents);
    const entries = schema.dynamicSchema();
    if (entries !== null) walk(entries, [...path, ANY_KEY], parents);
  };
  walk(root, [], []);
}

/**
 * Properties of a parent followed by those of its selected alternative, each key once. A key
 * declared by both takes the conjunction of the two declarations, the parent nearest.
 */
export function mergeProperties(
  parent: readonly PropertySchema[],
  alternative: readonly PropertySchema[],
): PropertySchema[] {
  const own = new Map(alternative.map(({ key, schema }) => [key, schema]));
  const keys = new Set(parent.map(({ key }) => key));
  return [
    ...parent.map(({ key, schema }) => {
      const narrowed = own.get(key);
      return narrowed === undefined
        ? { key, schema }
        : { key, schema: SchemaView.conjoin([schema, narrowed]) };
    }),
    ...alternative.filter(({ key }) => !keys.has(key)),
  ];
}
