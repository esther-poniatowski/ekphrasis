/**
 * Admission of a value in an absent field: whether the schema lets the field hold any value under
 * the current values of the record, so that the form offers no field whose every value would be
 * reported as one that must stay unfilled.
 *
 * The form model identifies keys whose presence alone violates a constraint. For other keys
 * the validator reads the conditions of the schema: a value is added
 * to a copy of the validated instance, and the issues of that copy tell whether the schema `false`
 * applies to the field. No condition is evaluated here, so the form cannot offer a field that the
 * messages then exclude.
 *
 * A condition may read the added value itself. Therefore, a field is excluded only when the
 * options of the field, its examples and one value of each JSON type are all rejected.
 */
import type { Field } from "../form/model";
import type { YamlPath } from "../model";
import { isJsonObject, type JsonValue } from "../schema/json";
import { startsWith, type Issue } from "./issues";
import type { UnfilledValues } from "./unfilled";
import { rejectsEveryValue } from "./validator-errors";

/** One value of each JSON type, filtered by the contract policy below. */
const TYPE_SAMPLES: readonly JsonValue[] = ["text", 0, true, [], {}, null];

export class FieldAdmission {
  private readonly answers = new Map<string, boolean>();

  /**
   * @param instance Instance given to the validator, without its unfilled values.
   * @param check Issues that the standard keywords of the schema raise on an instance.
   */
  constructor(
    private readonly instance: JsonValue,
    private readonly unfilled: UnfilledValues,
    private readonly check: (instance: JsonValue) => readonly Issue[],
  ) {}

  /**
   * Whether the schema admits a value in `field`, absent from the instance. A value that fails
   * another constraint, such as a type or a pattern, leaves the field admitted. The answer is
   * computed at the first call for the field, so a field that no selector offers costs nothing.
   */
  admits(field: Field): boolean {
    if (field.node === null && field.excludedKey) return false;
    const known = this.answers.get(field.id);
    if (known !== undefined) return known;
    const answer = this.samplesOf(field).some((value) => !this.rejects(field.path, value));
    this.answers.set(field.id, answer);
    return answer;
  }

  /** Whether `value`, added at `path`, meets the schema `false` there or at a group above. */
  private rejects(path: YamlPath, value: JsonValue): boolean {
    return this.check(withValue(this.instance, path, value)).some(
      (item) => rejectsEveryValue(item) && startsWith(path, item.path),
    );
  }

  /** Values tried in `field`, those most likely to be admitted first. */
  private samplesOf(field: Field): readonly JsonValue[] {
    const options = "options" in field ? field.options.map((option) => option.value) : [];
    const samples = [...options, ...field.examples, ...TYPE_SAMPLES];
    return samples.filter((value) => !this.unfilled.has(value));
  }
}

/**
 * Copy of `target` holding `value` at `path`. A parent that is absent or unfilled becomes a
 * mapping or a sequence, as the commit of the value would write it.
 */
export function withValue(
  target: JsonValue | undefined,
  path: YamlPath,
  value: JsonValue,
): JsonValue {
  const [segment, ...rest] = path;
  if (segment === undefined) return value;
  if (typeof segment === "number") {
    const items = Array.isArray(target) ? [...(target as readonly JsonValue[])] : [];
    items[segment] = withValue(items[segment], rest, value);
    return items;
  }
  const entries = isJsonObject(target) ? target : {};
  return { ...entries, [segment]: withValue(entries[segment], rest, value) };
}
