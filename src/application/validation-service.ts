/**
 * Use case that validates an instance against its schema, in the order of checks that the
 * feature note on validation fixes:
 *
 * 1. Unfilled values are set apart: the entries of mappings holding one are removed from the
 *    value given to the validator. A required field left unfilled then fails the keyword
 *    `required` only, and is reported as missing; an optional one raises no issue.
 * 2. The standard keywords of JSON Schema check the remaining values, through the validator.
 * 3. The rules of the keyword `x-rules` run on the filled fields.
 *
 * A schema set is compiled once, at its first validation, and reused for every commit. The
 * defects of the schema that no instance affects are found once as well, and reported with
 * every validation: a required property absent from the properties, a value declared unfilled
 * but admitted by a field, a keyword `x-identifier` designating no declared field, a malformed
 * keyword `x-reference`, and subschemas composed for one field whose constraints no single
 * control can express. The form also checks whether built-in rules can reach their operands,
 * whether a field supports its presentation settings and whether its labels distinguish choices.
 */
import {
  admittedUnfilledValues,
  checkRules,
  compositionConflicts,
  formSchemaIssues,
  FieldAdmission,
  InstanceData,
  issue,
  issuesFromValidatorErrors,
  MISSING_MESSAGE,
  NO_HOST,
  PREDEFINED_CHECKERS,
  pruneUnfilled,
  referenceDefects,
  SchemaView,
  undeclaredRequirements,
  type CheckerEnvironment,
  type Constraint,
  type FormModel,
  type Issue,
  type JsonValue,
  type SchemaIssue,
  type SchemaSet,
  type YamlNode,
} from "../domain";
import { identifierDefects } from "./anagraphe-adapters";
import { SchemaCompileError } from "../errors";
import type { InstanceValidator, SchemaValidator } from "./protocols";
import type { CheckerContext } from "./protocols";

export interface ValidationReport {
  /** Checklist labels selected by the rules of the current instance. */
  readonly choices: ReadonlyMap<string, ReadonlySet<string>>;
  readonly issues: readonly Issue[];
  /** Context reported by external checkers beside their issues. */
  readonly contexts: readonly CheckerContext[];
  /**
   * Constraints of the conditional rules whose condition holds under the current values, so
   * the form can mark a field required or disable it before any issue arises.
   */
  readonly constraints: readonly Constraint[];
  /** Absent fields in which the schema admits a value under the current values. */
  readonly admission: FieldAdmission;
  /**
   * Defects of the schema found while validating: a schema refused by the validator, a required
   * property absent from the properties, a value declared unfilled but admitted by a field,
   * conflicting constraints of composed subschemas, and rule declarations that are malformed or
   * name no checker.
   */
  readonly schemaIssues: readonly SchemaIssue[];
}

export class ValidationService {
  private readonly compiled = new WeakMap<SchemaSet, InstanceValidator | SchemaCompileError>();
  private readonly defects = new WeakMap<
    SchemaSet,
    {
      readonly bindingKey: string;
      readonly nullIsValue: boolean;
      readonly defects: readonly SchemaIssue[];
    }
  >();

  constructor(
    private readonly validator: SchemaValidator,
    private readonly environment: CheckerEnvironment = NO_HOST,
    private readonly externalCheckerNames: () => ReadonlySet<string> = () => new Set(),
  ) {}

  /** Report of the instance `tree`, whose form model under `schemas` is `model`. */
  validate(schemas: SchemaSet, model: FormModel, tree: YamlNode): ValidationReport {
    const { unfilled } = model;
    const data = InstanceData.fromTree(tree, unfilled);
    const defects = this.defectsOf(schemas, model.bindingKey, unfilled.nullIsValue);
    const rootUnfilled = data.unfilled.has(data.value);
    if (rootUnfilled && !("children" in model.root)) {
      return {
        issues: [issue([], "required", MISSING_MESSAGE, { missing: true })],
        contexts: [],
        constraints: [],
        choices: new Map(),
        admission: new FieldAdmission(data.value, unfilled, () => []),
        schemaIssues: defects,
      };
    }
    // An empty instance is validated as an empty mapping, so each required field is reported.
    const instance: JsonValue = rootUnfilled ? {} : pruneUnfilled(data.value, data.unfilled);

    const schemaIssues: SchemaIssue[] = [...defects];
    let check: (value: JsonValue) => readonly Issue[] = () => [];
    const validator = this.validatorOf(schemas);
    if (validator instanceof SchemaCompileError) {
      schemaIssues.push({ path: "", message: validator.message });
    } else {
      check = (value) => issuesFromValidatorErrors(validator.validate(value), value);
    }
    const standard = check(instance);

    const rules = checkRules(
      model.root,
      data,
      this.environment,
      PREDEFINED_CHECKERS,
      this.externalCheckerNames(),
    );
    return {
      issues: [...standard, ...withoutRepeatedMissing(standard, rules.issues)],
      contexts: [],
      constraints: rules.constraints,
      choices: rules.choices,
      admission: new FieldAdmission(instance, unfilled, check),
      schemaIssues: [...schemaIssues, ...rules.problems],
    };
  }

  /** Defects of `schemas`, the property `bindingKey` of the root left out, computed once. */
  private defectsOf(
    schemas: SchemaSet,
    bindingKey: string,
    nullIsValue: boolean,
  ): readonly SchemaIssue[] {
    const cached = this.defects.get(schemas);
    if (
      cached !== undefined &&
      cached.bindingKey === bindingKey &&
      cached.nullIsValue === nullIsValue
    )
      return cached.defects;
    const root = SchemaView.root(schemas);
    const defects = [
      ...undeclaredRequirements(root, bindingKey),
      ...admittedUnfilledValues(root, bindingKey),
      ...identifierDefects(schemas),
      ...referenceDefects(root, bindingKey),
      ...compositionConflicts(root, bindingKey),
      ...formSchemaIssues(root, bindingKey, nullIsValue),
    ];
    this.defects.set(schemas, { bindingKey, nullIsValue, defects });
    return defects;
  }

  private validatorOf(schemas: SchemaSet): InstanceValidator | SchemaCompileError {
    let validator = this.compiled.get(schemas);
    if (validator === undefined) {
      try {
        validator = this.validator.compile(schemas);
      } catch (error) {
        if (!(error instanceof SchemaCompileError)) throw error;
        validator = error;
      }
      this.compiled.set(schemas, validator);
    }
    return validator;
  }
}

/** Issues of `later` without those reporting missing a field that `earlier` reports missing. */
function withoutRepeatedMissing(earlier: readonly Issue[], later: readonly Issue[]): Issue[] {
  const missing = new Set(earlier.filter((item) => item.missing).map((item) => item.id));
  return later.filter((item) => !(item.missing && missing.has(item.id)));
}
