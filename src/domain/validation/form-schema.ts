/** Schema warnings independent of the current values, including fields of empty collections. */
import { ANY_ITEM, ANY_KEY, printFieldPath, type PatternSegment } from "@anagraphe/read";
import {
  choiceOptions,
  isFieldKind,
  isMappingKind,
  isScalarKind,
  isSequenceKind,
  resolveKind,
  type FieldKind,
} from "../form/kinds";
import { alternativeTitle, checklistLabel, optionLabel, propertyLabel } from "../form/labels";
import type { SchemaIssue } from "../form/model";
import { DEFAULT_BINDING_KEY } from "../schema/binding-key";
import { mergeProperties, walkFieldSchemas } from "../schema/field-walk";
import type { SchemaView } from "../schema/schema-view";
import { rulePathProblems } from "./rule-paths";
import { UnfilledValues } from "./unfilled";

type Path = readonly PatternSegment[];
type Report = (path: Path, message: string) => void;

export function formSchemaIssues(
  root: SchemaView,
  bindingKey = DEFAULT_BINDING_KEY,
  nullIsValue = false,
): SchemaIssue[] {
  const issues = new Map<string, SchemaIssue>();
  const unfilled = new UnfilledValues(root.unfilledValues, nullIsValue);
  const report: Report = (path, message) => {
    const id = printFieldPath(path);
    issues.set(`${id}\n${message}`, { path: id, message });
  };
  walkFieldSchemas(
    root,
    (schema, path, ancestors) => {
      if (schema.rejectsAll) return;
      const parent = ancestors.at(-1);
      if (path.at(-1) === ANY_ITEM && parent && resolveKind(parent).kind === "choices") return;
      checkLabels(schema, path, bindingKey, unfilled, report);
    },
    bindingKey,
    (schema, path, ancestors) => {
      if (schema.rejectsAll) return;
      checkPresentation(schema, path, ancestors, report);
      for (const problem of rulePathProblems(schema, ancestors)) report(path, problem);
    },
  );
  return [...issues.values()];
}

function admitsKind(kind: FieldKind, type: string): boolean {
  if (isMappingKind(kind)) return type === "object";
  if (isSequenceKind(kind)) return type === "array";
  if (kind === "number") return type === "number" || type === "integer";
  if (kind === "boolean") return type === "boolean";
  if (kind === "choice") return type !== "object" && type !== "array";
  if (kind === "target-reference") return type === "string" || type === "object";
  return type === "string";
}

function checkPresentation(
  schema: SchemaView,
  path: Path,
  ancestors: readonly SchemaView[],
  report: Report,
): void {
  const kind = resolveKind(schema).kind;
  const types = schema.types.filter((type) => type !== "null");
  if (
    kind &&
    schema.declaredKind &&
    isFieldKind(schema.declaredKind) &&
    types.length &&
    !types.some((type) => admitsKind(kind, type))
  ) {
    report(
      path,
      `The kind \`${kind}\` declared by \`x-kind\` cannot edit a value of type ${types.join(" or ")}.`,
    );
  }

  const check = (keyword: string, allowed: boolean, position: string): void => {
    if (!allowed && schema.hasAnnotation(keyword)) {
      report(path, `The keyword \`${keyword}\` applies only to ${position}.`);
    }
  };
  check("x-list-layout", kind === "list", "a list");
  check("x-collapsed", kind === null || !isScalarKind(kind), "a group or collection");
  const property = typeof path.at(-1) === "string";
  const row = path.at(-2);
  const collection = ancestors.at(-2);
  const container = collection ? resolveKind(collection).kind : null;
  const column =
    property &&
    ((row === ANY_ITEM && container === "table") ||
      (row === ANY_KEY && container === "keyed-table"));
  check("x-align", kind === "latex" || column, "a formula or a table column");
  check(
    "x-tree-role",
    property && row === ANY_ITEM && container === "tree" && (kind === null || isScalarKind(kind)),
    "a scalar property of a tree item",
  );
  if (schema.hasAnnotation("x-graph-role")) {
    const graph = ancestors.some((parent) => resolveKind(parent).kind === "graph");
    const graphRecords = ["nodes", "edges"].includes(ancestors[1]?.declaredGraphRole ?? "");
    const rootRecords =
      path.length === 1 &&
      kind === "records" &&
      ["nodes", "edges"].includes(schema.declaredGraphRole ?? "");
    check(
      "x-graph-role",
      graph || graphRecords || rootRecords,
      "a field inside a graph or a root collection of graph records",
    );
  }
}

interface Label {
  readonly path: Path;
  readonly name: string;
  readonly text: string;
  readonly title: string | null;
}

/** Compare only labels that can appear together in the same control or group. */
function checkGroup(labels: readonly Label[], report: Report): void {
  const seen = new Map<string, string>();
  for (const { path, name, text, title } of labels) {
    const display = text.trim().replace(/\s+/g, " ");
    if (display === "" || title?.trim() === "") {
      report(path, `The label of ${name} is blank.`);
      continue;
    }
    const first = seen.get(display);
    if (first === undefined) seen.set(display, name);
    else report(path, `The label \`${display}\` identifies both ${first} and ${name}.`);
  }
}

function checkLabels(
  schema: SchemaView,
  path: Path,
  bindingKey: string,
  unfilled: UnfilledValues,
  report: Report,
): void {
  if (!path.length && schema.title?.trim() === "") report(path, "The title of the form is blank.");
  const kind = resolveKind(schema).kind;
  if (kind === "choice" || kind === "choices") {
    const options = kind === "choice" ? schema : schema.items();
    if (options === null) return;
    checkGroup(
      (choiceOptions(options) ?? [])
        .filter((option) => !unfilled.has(option.value))
        .map((option) => ({
          path,
          name: `the option \`${JSON.stringify(option.value)}\``,
          title: option.title,
          text: kind === "choice" ? optionLabel(option) : checklistLabel(option),
        })),
      report,
    );
    return;
  }
  if (kind !== null && !isMappingKind(kind)) return;
  const alternatives = schema.oneOf();
  const base = schema.properties();
  checkGroup(
    alternatives.map(({ title }, index) => ({
      path,
      title,
      text: alternativeTitle(title, index),
      name: `alternative #${index + 1}`,
    })),
    report,
  );
  const groups = alternatives.length
    ? alternatives.map((alternative) => mergeProperties(base, alternative.properties()))
    : [base];
  for (const group of groups) {
    checkGroup(
      group.flatMap(({ key, schema: property }) => {
        if (property.rejectsAll || (!path.length && key === bindingKey)) return [];
        return [
          {
            path: [...path, key],
            name: `the field \`${key}\``,
            text: propertyLabel(key, property.title),
            title: property.title,
          },
        ];
      }),
      report,
    );
  }
}
