import { ANY_ITEM, ANY_KEY, type PatternSegment } from "@anagraphe/read";
import type { SchemaView } from "../schema/schema-view";
import { parseDeclaration, RuleDeclarationError } from "./rules/declaration";
import { PREDEFINED_CHECKERS } from "./rules/run";

/** Only reject a path when the schema excludes it. Missing constraints leave the step open. */
function admitsPath(
  schema: SchemaView,
  path: readonly PatternSegment[],
  seen: ReadonlySet<object> = new Set(),
): boolean {
  if (schema.rejectsAll) return false;
  const [head, ...tail] = path;
  if (head === undefined) return true;
  const identity = schema.identity;
  if (identity === null || seen.has(identity)) return true;

  if (head === ANY_KEY) {
    if (schema.types.length && !schema.types.includes("object")) return false;
    if (
      !schema.admitsDynamicKeys &&
      !schema.properties().some(({ schema: child }) => admitsPath(child, tail))
    ) {
      return false;
    }
  } else {
    const child = schema.pathChild(head === ANY_ITEM ? 0 : head);
    if (child === false || (child !== null && !admitsPath(child, tail))) return false;
  }

  // Each union constrains the same value. A path need only be possible in one branch of each.
  const next = new Set(seen).add(identity);
  return schema.parts().every((part) =>
    (["oneOf", "anyOf"] as const).every((keyword) => {
      const branches = part.alternatives(keyword);
      return !branches.length || branches.some((branch) => admitsPath(branch, path, next));
    }),
  );
}

/** Read the same bound operands as the running checker, without consulting the instance. */
export function rulePathProblems(schema: SchemaView, ancestors: readonly SchemaView[]): string[] {
  const problems: string[] = [];
  for (const raw of schema.rules) {
    try {
      const { check, args } = parseDeclaration(raw);
      const rule = PREDEFINED_CHECKERS.get(check)?.bind(args);
      for (const { argument, path, from } of rule?.localPaths ?? []) {
        // The required-property check already locates a missing required field at its own key.
        if (check === "required-when" && argument === "field") continue;
        const base =
          from === "root"
            ? (ancestors[0] ?? schema)
            : from === "parent"
              ? ancestors.at(-1)
              : schema;
        const segments: readonly PatternSegment[] =
          from === "item" ? [ANY_ITEM, ...path.segments] : path.segments;
        if (base && admitsPath(base, segments)) continue;
        problems.push(
          `The rule \`${check}\` sets \`${argument}\` to \`${path.text}\`, but the schema admits no such field${from === "item" ? " in an item" : ""}.`,
        );
      }
    } catch (error) {
      // The rule runner reports malformed declarations, including malformed path syntax.
      if (!(error instanceof RuleDeclarationError)) throw error;
    }
  }
  return problems;
}
