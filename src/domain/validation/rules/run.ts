/**
 * Run of the rules of the keyword `x-rules`, and of the rules implied by field kinds, over the
 * fields of a form model.
 *
 * A rule runs at each field whose schema declares it, provided the field is filled: no rule runs
 * on an unfilled field, as the order of checks requires. A declaration that is malformed, or
 * that names no checker, is reported once as a defect of the schema, and its rule does not run.
 */
import type { FieldKind } from "../../form/kinds";
import type { Field, SchemaIssue } from "../../form/model";
import type { JsonValue } from "../../schema/json";
import { unknownEntryMessage } from "../../links/entry-reference";
import type { InstanceData } from "../instance-data";
import { issue, type Issue } from "../issues";
import {
  parseDeclaration,
  RuleDeclarationError,
  type BoundRule,
  type Checker,
  type CheckerEnvironment,
  type Constraint,
  type RuleDeclaration,
} from "./declaration";
import { RELATIONAL_CHECKERS } from "./relational-checkers";
import { SEQUENCE_CHECKERS } from "./sequence-checkers";
import { TEXT_CHECKERS } from "./text-checkers";
import { VALUE_CHECKERS } from "./value-checkers";
import { choicesFrom } from "./choices-from";

/** Predefined checkers, by name. */
export const PREDEFINED_CHECKERS: ReadonlyMap<string, Checker> = new Map(
  [
    ...TEXT_CHECKERS,
    ...SEQUENCE_CHECKERS,
    ...RELATIONAL_CHECKERS,
    ...VALUE_CHECKERS,
    choicesFrom,
  ].map((checker) => [checker.name, checker]),
);

/**
 * Rules implied by a field kind, checked like declared rules on a filled text: a label holds one
 * word, and a line of Markdown holds no line break. Each is reported under the name of its kind.
 */
const IMPLICIT_RULES: Readonly<Partial<Record<FieldKind, { rejects: RegExp; message: string }>>> = {
  label: { rejects: /\s/, message: "The label must hold one word, without spaces." },
  "markdown-line": {
    rejects: /[\n\r]/,
    message: "The text must hold one line, without line breaks.",
  },
};

export interface RuleReport {
  readonly choices: ReadonlyMap<string, ReadonlySet<string>>;
  readonly issues: readonly Issue[];
  /** Constraints of the conditional rules whose condition holds, in the order of the fields. */
  readonly constraints: readonly Constraint[];
  /** Malformed declarations, each reported at the first field that declares it. */
  readonly problems: readonly SchemaIssue[];
}

type Binding =
  | { readonly declaration: RuleDeclaration; readonly rule: BoundRule }
  | { readonly declaration: RuleDeclaration; readonly external: true }
  | { readonly problem: string };

/** Issues of the rules declared under `root`, on `data`. */
export function checkRules(
  root: Field,
  data: InstanceData,
  environment: CheckerEnvironment,
  checkers: ReadonlyMap<string, Checker> = PREDEFINED_CHECKERS,
  externalCheckers: ReadonlySet<string> = new Set(),
): RuleReport {
  // A subschema is shared by every field that it describes, such as the items of a sequence, so
  // each declaration binds once, keyed by its value in the schema.
  const bindings = new Map<JsonValue, Binding>();
  const issues: Issue[] = [];
  const constraints: Constraint[] = [];
  const choices = new Map<string, ReadonlySet<string>>();
  const problems = new Map<string, SchemaIssue>();

  const bind = (raw: JsonValue): Binding => {
    const known = bindings.get(raw);
    if (known !== undefined) return known;
    let binding: Binding;
    try {
      const declaration = parseDeclaration(raw);
      const checker = checkers.get(declaration.check);
      binding =
        checker !== undefined
          ? { declaration, rule: checker.bind(declaration.args) }
          : externalCheckers.has(declaration.check)
            ? { declaration, external: true }
            : { problem: `The rule \`${declaration.check}\` names no checker known to ekphrasis.` };
    } catch (error) {
      if (!(error instanceof RuleDeclarationError)) throw error;
      binding = { problem: error.message };
    }
    bindings.set(raw, binding);
    return binding;
  };

  const visit = (field: Field): void => {
    const filled = field.rules.length > 0 && data.isFilled(field.path);
    for (const raw of field.rules) {
      const binding = bind(raw);
      if ("problem" in binding) {
        if (!problems.has(binding.problem)) {
          problems.set(binding.problem, { path: field.id, message: binding.problem });
        }
      } else if (!("external" in binding)) {
        const { declaration, rule } = binding;
        const context = { base: field.path, data, environment };
        if (rule.choices) {
          const admitted = rule.choices(context);
          const previous = choices.get(field.id);
          const allowed = previous
            ? new Set([...previous].filter((value) => admitted.has(value)))
            : admitted;
          choices.set(field.id, allowed);
          if (field.kind === "choices") {
            for (const item of field.items) {
              const value = data.at(item.path);
              if (typeof value !== "string" || allowed.has(value)) continue;
              issues.push(
                issue(
                  item.path,
                  declaration.check,
                  declaration.message ??
                    `The selection \`${value}\` is outside the admitted choices.`,
                  { severity: declaration.severity },
                ),
              );
            }
          }
        }
        if (!filled) continue;
        constraints.push(...(rule.constraints?.(context) ?? []));
        for (const finding of rule(context)) {
          issues.push(
            issue(finding.path, declaration.check, declaration.message ?? finding.message, {
              severity: declaration.severity,
              missing: finding.missing ?? false,
              unresolved: finding.unresolved ?? false,
            }),
          );
        }
      }
    }
    const kind = "mixed" in field && field.mixed ? field.mixed.textKind : field.kind;
    const implicit = IMPLICIT_RULES[kind];
    const value = data.at(field.path);
    const filledText = typeof value === "string" && data.isFilled(field.path);
    if (implicit !== undefined && filledText && implicit.rejects.test(value)) {
      issues.push(issue(field.path, kind, implicit.message));
    }
    const reference = "reference" in field ? field.reference : null;
    // The entries are read from other records through the host, which may not hold them yet.
    const entries = reference === null ? null : (environment.referenceEntries?.(reference) ?? null);
    if (reference !== null && entries !== null && filledText) {
      const message = unknownEntryMessage(value, reference, entries);
      if (message !== null) issues.push(issue(field.path, "x-reference", message));
    }
    const children = "children" in field ? field.children : "items" in field ? field.items : [];
    for (const child of children) visit(child);
  };

  visit(root);
  return { issues, constraints, choices, problems: [...problems.values()] };
}
