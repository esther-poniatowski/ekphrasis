/**
 * Application orchestration of the custom checkers of a form model. The service keeps project
 * code behind the runner port: schemas select registered names by their rule declarations, and
 * the settings select instance checkers by the schema of an instance, while the adapter supplies
 * the current runner, the reason it is missing, and the instance path for the local machine.
 */
import { FieldPathError, parseFieldPath } from "@anagraphe/read";
import { ProfileError, resolveLocus, splitLocationName } from "@elenchos/profile";
import {
  fieldChain,
  withValue,
  GlobPattern,
  InstanceData,
  UnfilledValues,
  isJsonObject,
  issue,
  parseDeclaration,
  type Field,
  type FormModel,
  type Issue,
  type IssueOrigin,
  type JsonObject,
  type JsonValue,
  type RuleDeclaration,
  type Severity,
  type YamlNode,
  type YamlPath,
} from "../domain";
import type {
  CheckerContext,
  ChoiceScope,
  CustomCheckerContext,
  CustomCheckerIssue,
  CustomCheckerItem,
  CustomCheckerRegistration,
  CustomCheckerRunner,
  LocatedCheckerIssue,
} from "./protocols";

/** Issues and non-issue context produced by the custom checkers of one validation. */
export interface CustomValidationReport {
  readonly issues: readonly Issue[];
  readonly contexts: readonly CheckerContext[];
}

/** A failed call must not turn a restricted selector into an unrestricted one. */
interface CheckerResult extends CustomValidationReport {
  readonly failed?: true;
}

/** Keys interpreted by every rule declaration rather than passed to its checker. */
const COMMON_RULE_KEYS = new Set(["check", "severity", "message"]);

/** Reason given when the adapter supplies none: the machine has no checker runner. */
const NO_RUNNER = "Python checkers are unavailable";

/** Where the issues of one call display, and what a rule declaration fixes for them. */
interface Placement {
  readonly checker: string;
  /** Field that declares the rule, or the root for an instance checker. */
  readonly declaringPath: YamlPath;
  /** Severity of a returned string, of a failed call, and of every issue when fixed. */
  readonly severity: Severity;
  /** Whether the declaration states a severity, which then overrides the returned ones. */
  readonly severityFixed: boolean;
  /** Message of the declaration, which replaces every returned message. */
  readonly message: string | null;
}

export class CustomCheckerService {
  constructor(
    private readonly registrations: () => readonly CustomCheckerRegistration[],
    private readonly runner: () => CustomCheckerRunner | null,
    private readonly resolveFile: (vaultPath: string) => string,
    private readonly unavailableReason: () => string = () => NO_RUNNER,
  ) {}

  /** Names that built-in validation must recognize as externally implemented rules. */
  get checkerNames(): ReadonlySet<string> {
    return new Set(this.registrations().map(({ name }) => name));
  }

  /**
   * Run every registered custom rule declared by a filled field, in declaration order, then every
   * instance checker whose schema patterns match `schema`, the reference binding the instance.
   */
  async validate(
    path: string,
    model: FormModel,
    tree: YamlNode,
    schema = "",
  ): Promise<readonly Issue[]> {
    return (await this.validateReport(path, model, tree, schema)).issues;
  }

  /** Run custom validation and keep its non-issue context beside its issues. */
  async validateReport(
    path: string,
    model: FormModel,
    tree: YamlNode,
    schema = "",
  ): Promise<CustomValidationReport> {
    const registrations = this.registrations();
    if (registrations.length === 0) return { issues: [], contexts: [] };
    const registered = this.checkerNames;
    const data = InstanceData.fromTree(tree, new UnfilledValues(model.unfilled));
    const calls: Promise<CustomValidationReport>[] = [];
    this.visit(model.root, (field, raw) => {
      let declaration: RuleDeclaration;
      try {
        declaration = parseDeclaration(raw);
      } catch {
        // Built-in validation owns malformed-declaration diagnostics.
        return;
      }
      if (!registered.has(declaration.check) || !data.isFilled(field.path)) return;
      if (isJsonObject(raw) && raw["choices"] === true) return;
      const placement: Placement = {
        checker: declaration.check,
        declaringPath: field.path,
        severity: declaration.severity,
        severityFixed: isJsonObject(raw) && raw["severity"] !== undefined,
        message: declaration.message,
      };
      const input = { value: data.at(field.path) ?? null, path: field.id, args: argumentsOf(raw) };
      calls.push(this.run(placement, input, model.root, data, path));
    });
    if (data.isFilled([])) {
      for (const registration of registrations) {
        if (!selects(registration, schema)) continue;
        calls.push(this.checkInstance(registration, model.root, data, path));
      }
    }
    const reports = await Promise.all(calls);
    return {
      issues: reports.flatMap(({ issues }) => issues),
      contexts: reports.flatMap(({ contexts }) => contexts),
    };
  }

  /** Ask the instance checkers about the empty item at its actual position, without a commit. */
  async draftScopes(
    path: string,
    schema: string,
    model: FormModel,
    field: Field,
  ): Promise<readonly ChoiceScope[] | null> {
    const root = model.root;
    const chain = fieldChain(root, field.path);
    const item = chain?.find((entry, index) => {
      const parent = chain[index - 1];
      return parent && "items" in parent && parent.next === entry;
    });
    if (!root.node) return [];
    const unfilled = new UnfilledValues(model.unfilled);
    const instance = InstanceData.fromTree(root.node, unfilled);
    const data = item
      ? new InstanceData(
          withValue(instance.value, item.path, "children" in item ? {} : null),
          unfilled,
        )
      : instance;
    const rules = field.rules.filter((rule) => isJsonObject(rule) && rule["choices"] === true);
    if (rules.length) {
      const scopes: ChoiceScope[] = [];
      for (const raw of rules) {
        const declaration = parseDeclaration(raw);
        if (!this.checkerNames.has(declaration.check)) return null;
        const report = await this.run(
          {
            checker: declaration.check,
            declaringPath: field.path,
            severity: declaration.severity,
            severityFixed: false,
            message: declaration.message,
          },
          { value: data.at(field.path) ?? null, path: field.id, args: argumentsOf(raw) },
          root,
          data,
          path,
        );
        const matching = report.contexts.flatMap((context) =>
          context.path === field.id && context.choiceScope ? [context.choiceScope] : [],
        );
        if (report.failed || !matching.length || matching.some((scope) => !scope.targets))
          return null;
        scopes.push(...matching);
      }
      return scopes;
    }
    if (!item) return [];
    const reports = await Promise.all(
      this.registrations()
        .filter((registration) => selects(registration, schema))
        .map((registration) => this.checkInstance(registration, root, data, path)),
    );
    if (reports.some((report) => report.failed)) return null;
    return reports.flatMap((report) =>
      report.contexts.flatMap((context) =>
        context.path === field.id && context.choiceScope ? [context.choiceScope] : [],
      ),
    );
  }

  private checkInstance(
    registration: CustomCheckerRegistration,
    root: Field,
    data: InstanceData,
    path: string,
  ): Promise<CheckerResult> {
    const placement: Placement = {
      checker: registration.name,
      declaringPath: [],
      severity: "error",
      severityFixed: false,
      message: null,
    };
    const input = { value: data.value, path: "", args: registration.arguments ?? {} };
    return this.run(placement, input, root, data, path);
  }

  private async run(
    placement: Placement,
    input: { readonly value: JsonValue; readonly path: string; readonly args: JsonObject },
    root: Field,
    data: InstanceData,
    path: string,
  ): Promise<CheckerResult> {
    const runner = this.runner();
    if (runner === null) {
      return {
        failed: true,
        issues: [
          issue(
            placement.declaringPath,
            placement.checker,
            `The custom checker \`${placement.checker}\` did not run because ${this.unavailableReason()}.`,
            { severity: "warning" },
          ),
        ],
        contexts: [],
      };
    }
    try {
      const returned = await runner.call({
        checker: placement.checker,
        value: input.value,
        instance: data.value,
        path: input.path,
        file: this.resolveFile(path),
        arguments: input.args,
      });
      return {
        issues: returned
          .filter((item): item is CustomCheckerIssue => !isContext(item))
          .map((item) => convert(item, placement, root, data)),
        contexts: returned
          .filter(isContext)
          .map((item) => contextOf(item, placement.checker, root)),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        failed: true,
        issues: [
          issue(placement.declaringPath, placement.checker, placement.message ?? message, {
            severity: placement.severity,
          }),
        ],
        contexts: [],
      };
    }
  }

  private visit(field: Field, receive: (field: Field, rule: JsonValue) => void): void {
    for (const rule of field.rules) receive(field, rule);
    const children = "children" in field ? field.children : "items" in field ? field.items : [];
    for (const child of children) this.visit(child, receive);
  }
}

/** Whether one returned item supplies checker context instead of reporting an issue. */
function isContext(item: CustomCheckerItem): item is CustomCheckerContext {
  return typeof item !== "string" && "kind" in item && item.kind === "context";
}

/** Context of one checker in the naming convention of the application layer. */
function contextOf(item: CustomCheckerContext, checker: string, root: Field): CheckerContext {
  if (item.path !== undefined) {
    const field = fieldChain(root, parseFieldPath(item.path))?.at(-1);
    if (!field || !("targetReference" in field) || !field.targetReference) {
      throw new Error(`Expected a target reference for checker context at ${item.path}`);
    }
  } else if (item.target !== undefined || item.choice_scope !== undefined) {
    throw new Error("A checker link or choice scope requires the path of a target reference");
  }
  return {
    checker,
    ...(item.path === undefined ? {} : { path: item.path }),
    ...(item.target === undefined ? {} : { target: item.target }),
    ...(item.choice_scope === undefined ? {} : { choiceScope: item.choice_scope }),
    label: item.label,
    value: item.value,
    ...(item.description === undefined ? {} : { description: item.description }),
    ...(item.properties === undefined || Object.keys(item.properties).length === 0
      ? {}
      : { properties: item.properties }),
  };
}

/** Whether `registration` checks the instances bound by the schema reference `schema`. */
function selects(registration: CustomCheckerRegistration, schema: string): boolean {
  if (schema === "") return false;
  return (registration.schemas ?? []).some((pattern) => new GlobPattern(pattern).matches(schema));
}

/**
 * Issue of one returned item. A string stays at the declaring field. A located item takes its own
 * place: a field path, a JSON Pointer, or the locus of the name of a logical location, which the
 * findings profile of Elenchos reads and resolves, keyed entries included. An item whose locus
 * names no node of a document, such as a typed locus, stays at the root, with its locus kept in
 * its origin. An error at a field of the form left unfilled reports a missing field, as for the
 * built-in checks; at a path designating no field, it reports an invalid value.
 */
function convert(
  returned: CustomCheckerIssue,
  placement: Placement,
  root: Field,
  data: InstanceData,
): Issue {
  if (typeof returned === "string") {
    return issue(placement.declaringPath, placement.checker, placement.message ?? returned, {
      severity: placement.severity,
    });
  }
  let path: YamlPath;
  let locus: string | undefined;
  try {
    locus = locusOf(returned);
    path = returned.path !== undefined ? parseFieldPath(returned.path) : placeOf(locus, data.value);
  } catch (error) {
    if (!(error instanceof FieldPathError || error instanceof ProfileError)) throw error;
    return issue(placement.declaringPath, placement.checker, error.message, {
      severity: placement.severity,
    });
  }
  const severity = placement.severityFixed ? placement.severity : returned.severity;
  const origin = originOf(returned, locus);
  const controlledBy = controllingFieldOf(returned, root, data.value);
  const unfilledField = path.length > 0 && fieldChain(root, path) !== null && !data.isFilled(path);
  return issue(path, placement.checker, placement.message ?? returned.message, {
    severity,
    missing: severity === "error" && unfilledField,
    ...(controlledBy === undefined ? {} : { controlledBy }),
    ...(origin === null ? {} : { origin }),
  });
}

/**
 * Locus of a located item: the locus of its logical location, else its pointer, else its locus of
 * another form; `undefined` for an item located by a field path.
 *
 * @throws ProfileError When the name of the logical location is one that no producer writes.
 */
function locusOf(returned: LocatedCheckerIssue): string | undefined {
  if (returned.path !== undefined) return undefined;
  if (returned.location !== undefined) return splitLocationName(returned.location).locus;
  return returned.pointer ?? returned.locus;
}

/**
 * Field path of the node that `locus` names in `instance`, or the root when the locus names no
 * node of a document. Below the deepest node reached, the tokens left name fields absent from the
 * instance, such as a required field left unfilled, so they extend the path; under a list, a
 * token left names no entry, so the path stops at the list.
 */
function placeOf(locus: string | undefined, instance: JsonValue): YamlPath {
  if (locus === undefined) return [];
  let resolution;
  try {
    resolution = resolveLocus(instance, locus);
  } catch (error) {
    if (error instanceof TypeError) return [];
    throw error;
  }
  if (resolution === null) return [];
  const reached = valueAt(instance, resolution.path);
  return Array.isArray(reached) ? resolution.path : [...resolution.path, ...resolution.unresolved];
}

/** Node of `instance` at the positional path `path`, which designates an existing node. */
function valueAt(instance: JsonValue, path: YamlPath): JsonValue | undefined {
  let current: JsonValue | undefined = instance;
  for (const segment of path) {
    current = (current as Record<string | number, JsonValue> | undefined)?.[segment];
  }
  return current;
}

/** Existing form field whose value or presence activates `returned`, when the checker names one. */
function controllingFieldOf(
  returned: LocatedCheckerIssue,
  root: Field,
  instance: JsonValue,
): YamlPath | undefined {
  if (returned.controlled_by === undefined) return undefined;
  const path = placeOf(returned.controlled_by, instance);
  return path.length > 0 && fieldChain(root, path) !== null ? path : undefined;
}

/** Statements of a located item beside its message, or `null` without any. */
function originOf(returned: LocatedCheckerIssue, locus: string | undefined): IssueOrigin | null {
  const origin: IssueOrigin = {
    ...(returned.rule === undefined ? {} : { rule: returned.rule }),
    ...(returned.source_file === undefined ? {} : { sourceFile: returned.source_file }),
    ...(locus === undefined ? {} : { locus }),
    ...(returned.discriminator === undefined ? {} : { discriminator: returned.discriminator }),
    ...(returned.properties === undefined || Object.keys(returned.properties).length === 0
      ? {}
      : { properties: returned.properties }),
  };
  return Object.keys(origin).length === 0 ? null : origin;
}

/** Checker-specific arguments of a declaration already validated by `parseDeclaration`. */
function argumentsOf(raw: JsonValue): JsonObject {
  if (!isJsonObject(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter(([key]) => !COMMON_RULE_KEYS.has(key)));
}
