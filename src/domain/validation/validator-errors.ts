/**
 * Conversion of the errors of a JSON Schema validator into issues located by field paths.
 *
 * A validator locates an error by the JSON Pointer of the node checked, so three conversions
 * apply, as the implementation plan records:
 *
 * - a pointer becomes a field path, whose segments take their type from the instance (a key
 *   written with digits stays a key in a mapping);
 * - an error on a key of a mapping (a missing required key, a key outside the schema, a key that
 *   a name schema rejects) points to the mapping, so the key is appended to its path;
 * - the errors of the alternatives of a `oneOf` or an `anyOf` merge into the error of the keyword
 *   itself, so each such keyword yields one issue.
 */
import { fromPointer } from "@anagraphe/read";
import type { YamlPath } from "../model";
import type { JsonObject, JsonValue } from "../schema/json";
import { issue, MISSING_MESSAGE, type Issue } from "./issues";

/** Error of a JSON Schema validator, in the form of Ajv without its library types. */
export interface ValidatorError {
  /** JSON Pointer of the node checked. */
  readonly pointer: string;
  readonly keyword: string;
  readonly params: JsonObject;
  /** Message of the validator, used when no message of ekphrasis covers the keyword. */
  readonly message: string;
  /** Key of the mapping at `pointer` whose name failed a check under `propertyNames`. */
  readonly propertyName: string | null;
}

/** Keywords whose failure is the failure of all of their alternatives. */
const ALTERNATIVE_KEYWORDS = new Set(["oneOf", "anyOf"]);

/** Keywords whose error designates a key of the mapping at the pointer, by a parameter. */
const KEY_PARAMETERS: Readonly<Record<string, string>> = {
  required: "missingProperty",
  dependentRequired: "missingProperty",
  additionalProperties: "additionalProperty",
  unevaluatedProperties: "unevaluatedProperty",
  propertyNames: "propertyName",
};

/**
 * Keywords whose failure rejects every value of the field that they locate: the schema `false`
 * applied to the field itself, or to the keys that `properties` does not declare. The keyword
 * `unevaluatedProperties` stands apart, since its failure may follow from another constraint: a
 * branch that fails declares no key.
 */
const REJECTING_KEYWORDS: ReadonlySet<string> = new Set(["false schema", "additionalProperties"]);

/** Whether `item`, converted from an error of the validator, rejects every value at its path. */
export function rejectsEveryValue(item: Issue): boolean {
  return REJECTING_KEYWORDS.has(item.checker);
}

/**
 * Issues of the errors reported on `instance`, the value given to the validator, in the order
 * of the errors. The errors must keep the order of the validator, in which the errors of the
 * alternatives of a `oneOf` immediately precede the error of the `oneOf`.
 */
export function issuesFromValidatorErrors(
  errors: readonly ValidatorError[],
  instance: JsonValue,
): Issue[] {
  const kept: ValidatorError[] = [];
  const absorbed = new Map<ValidatorError, readonly ValidatorError[]>();
  for (const error of errors) {
    // The failure of `if` reports the failure of its `then` or `else`, whose errors stand apart.
    if (error.keyword === "if") continue;
    // A key rejected by `propertyNames` is reported once, by the error of that keyword.
    if (error.propertyName !== null && error.keyword !== "propertyNames") continue;
    if (ALTERNATIVE_KEYWORDS.has(error.keyword)) {
      const alternatives: ValidatorError[] = [];
      while (kept.length > 0 && isAtOrBelow(kept[kept.length - 1]!.pointer, error.pointer)) {
        alternatives.unshift(kept.pop()!);
      }
      absorbed.set(error, alternatives);
    }
    kept.push(error);
  }
  const issues: Issue[] = [];
  const seen = new Set<string>();
  for (const error of kept) {
    const converted = toIssue(error, absorbed.get(error) ?? [], instance);
    const key = `${converted.id}\u0000${converted.checker}\u0000${converted.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push(converted);
  }
  return issues;
}

function isAtOrBelow(pointer: string, ancestor: string): boolean {
  return pointer === ancestor || pointer.startsWith(`${ancestor}/`);
}

function toIssue(
  error: ValidatorError,
  alternatives: readonly ValidatorError[],
  instance: JsonValue,
): Issue {
  // The conversion is the field-path specification of Anagraphe. The validator reports each error
  // at a node of the instance that it validated, and `instance` is that instance, so the pointer
  // descends through no absent key and no scalar, the only pointers that `fromPointer` refuses.
  const path: YamlPath = fromPointer(error.pointer, instance);
  const parameter = KEY_PARAMETERS[error.keyword];
  const key = parameter === undefined ? undefined : error.params[parameter];
  const located = typeof key === "string" ? [...path, key] : path;
  const missing = error.keyword === "required" || error.keyword === "dependentRequired";
  return issue(located, error.keyword, messageOf(error, alternatives), { missing });
}

// --- Messages ------------------------------------------------------------------------------------

/** Text of a value, a string without its quotes. */
function plain(value: JsonValue | undefined): string {
  return typeof value === "string" ? value : JSON.stringify(value ?? null);
}

/** Value written as code, a string without its quotes. */
function code(value: JsonValue | undefined): string {
  return `\`${plain(value)}\``;
}

const COMPARISONS: Readonly<Record<string, string>> = {
  ">=": "at least",
  ">": "greater than",
  "<=": "at most",
  "<": "less than",
};

/** Expected form of the text of a format, stated by the message of its failure. */
const FORMAT_FORMS: ReadonlyMap<string, string> = new Map([
  ["date", "a calendar date written `YYYY-MM-DD`, such as `2026-03-01`"],
  ["duration", "an ISO 8601 duration, such as `PT1H30M`, `P3D` or `P2W`"],
]);

/** Message of a text failing the format `format`, with its expected form when it has one. */
function formatMessage(format: string): string {
  const form = FORMAT_FORMS.get(format);
  return form === undefined
    ? `The text must be a valid ${code(format)}.`
    : `The text must be ${form}.`;
}

function messageOf(error: ValidatorError, alternatives: readonly ValidatorError[]): string {
  const { params } = error;
  const limit = params["limit"];
  switch (error.keyword) {
    case "required":
      return MISSING_MESSAGE;
    case "dependentRequired":
      return `This field is required when ${code(params["property"])} is present.`;
    case "additionalProperties":
    case "unevaluatedProperties":
      return "This key is outside the schema.";
    case "propertyNames":
      return "This key is not admitted by the schema of the keys.";
    case "type": {
      const types = plain(params["type"] ?? "").split(",");
      return `The value must be of type ${types.map((type) => code(type)).join(" or ")}.`;
    }
    case "enum":
      return admittedValues(asList(params["allowedValues"]));
    case "const":
      return `The value must be ${code(params["allowedValue"])}.`;
    case "oneOf":
    case "anyOf":
      return alternativesMessage(error, alternatives);
    case "pattern":
      return `The text must match the pattern ${code(params["pattern"])}.`;
    case "format":
      return formatMessage(plain(params["format"]));
    case "minLength":
      return `The text must hold at least ${plain(limit)} characters.`;
    case "maxLength":
      return `The text must hold at most ${plain(limit)} characters.`;
    case "minimum":
    case "maximum":
    case "exclusiveMinimum":
    case "exclusiveMaximum":
      return `The value must be ${COMPARISONS[plain(params["comparison"])] ?? plain(params["comparison"])} ${plain(limit)}.`;
    case "multipleOf":
      return `The value must be a multiple of ${plain(params["multipleOf"])}.`;
    case "minItems":
      return `The sequence must hold at least ${plain(limit)} items.`;
    case "maxItems":
      return `The sequence must hold at most ${plain(limit)} items.`;
    case "minProperties":
      return `The mapping must hold at least ${plain(limit)} keys.`;
    case "maxProperties":
      return `The mapping must hold at most ${plain(limit)} keys.`;
    case "uniqueItems": {
      const positions = [Number(params["i"]), Number(params["j"])].sort((a, b) => a - b);
      return `Items #${positions[0]! + 1} and #${positions[1]! + 1} are identical.`;
    }
    case "false schema":
      return "This field must stay unfilled, since the schema admits no value here.";
    case "not":
      return "The value matches a schema that the field excludes.";
    default:
      return `The value fails the keyword ${code(error.keyword)} of the schema: ${error.message}.`;
  }
}

/**
 * Message of a failed `oneOf` or `anyOf`: the admitted values when every alternative fixes
 * values by `const` or `enum`, and else the failure of the alternatives as a whole.
 */
function alternativesMessage(
  error: ValidatorError,
  alternatives: readonly ValidatorError[],
): string {
  if (Array.isArray(error.params["passingSchemas"])) {
    return "The value matches several alternatives, whereas exactly one is admitted.";
  }
  const values = alternatives.flatMap((alternative): readonly (JsonValue | undefined)[] =>
    alternative.keyword === "const"
      ? [alternative.params["allowedValue"] ?? null]
      : alternative.keyword === "enum"
        ? asList(alternative.params["allowedValues"])
        : [undefined],
  );
  if (values.length > 0 && values.every((value) => value !== undefined)) {
    return admittedValues(values);
  }
  return "The value matches none of the admitted alternatives.";
}

function admittedValues(values: readonly JsonValue[]): string {
  return `The value must be one of: ${values.map((value) => code(value)).join(", ")}.`;
}

function asList(value: JsonValue | undefined): readonly JsonValue[] {
  return Array.isArray(value) ? (value as readonly JsonValue[]) : [];
}
