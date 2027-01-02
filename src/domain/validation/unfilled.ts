/**
 * An absent key is always unfilled. A contract may count null as data unless the schema
 * explicitly reserves it through `x-unfilled`.
 */
import { isJsonScalar, jsonEquals, type JsonValue, type JsonScalar } from "../schema/json";

export class UnfilledValues {
  readonly nullIsValue: boolean;
  /** First scalar placeholder, or undefined when no scalar represents an unanswered field. */
  readonly placeholder: JsonScalar | undefined;

  constructor(
    private readonly declared: readonly JsonValue[],
    nullIsValue = false,
  ) {
    this.nullIsValue = nullIsValue && !declared.includes(null);
    this.placeholder = declared.find(isJsonScalar) ?? (this.nullIsValue ? undefined : null);
  }

  /** Whether `value` is unfilled; `undefined` stands for an absent key. */
  has(value: JsonValue | undefined): boolean {
    if (value === undefined) return true;
    if (value === null) return !this.nullIsValue;
    return this.declared.some((unfilled) => jsonEquals(unfilled, value));
  }
}
