/**
 * Ports of the application layer.
 *
 * Interfaces through which the application consumes capabilities implemented in outer layers
 * (dependency inversion): parsing, editing and schema loading (infrastructure), host file access
 * and the link format of the host (adapters). The port of record identifiers is implemented by
 * the application itself, over the live index of the read package of Anagraphe, so that the
 * resolution of links does not depend on the module holding the index.
 */
import type { Resolution, Target } from "@anagraphe/read";
import type {
  BindingResult,
  EntryReference,
  ReferenceEntries,
  JsonObject,
  JsonValue,
  Severity,
  SchemaSet,
  SourceEdit,
  ValidatorError,
  YamlNode,
} from "../domain";

/** Converts a source text into the domain tree; raises `YamlParseError` on invalid input. */
export interface DocumentParser {
  parse(source: string): YamlNode;
}

/**
 * Applies the edits planned by the domain to a source text: writes the text of each scalar in its
 * selected style, and splices it, leaving every other character unchanged.
 */
export interface DocumentEditor {
  /** Text of `source` after `edits`, which must not overlap. */
  apply(source: string, edits: readonly SourceEdit[]): string;
}

/** Read access to text files of the host (e.g. JSON Schemas stored in the vault). */
export interface FileSource {
  /** Text of the file at the vault path `path`, or `null` when no such file exists. */
  read(path: string): Promise<string | null>;
  /** Host-guarded schema read; `admitted` authorizes an exact path in the current closure. */
  readSchema?(path: string, admitted: boolean): Promise<string | null>;
  /**
   * Text of the file at the exact vault path `path`, named by the configuration of the vault, or
   * `null` when no such file exists. Unlike `read`, it reaches a file that the host leaves out of
   * its file index, such as a hidden file.
   */
  readDeclared?(path: string): Promise<string | null>;
}

/** Creation of a new YAML instance without overwriting a host file. */
export interface InstanceStore {
  exists(path: string): Promise<boolean>;
  create(path: string, value: JsonObject): Promise<void>;
}

/**
 * Data file of the plugin, such as the file `data.json` of Obsidian: it holds the settings shared
 * by every machine that opens the vault, which a repository may track.
 */
export interface PluginDataFile {
  /** Data stored in the file, or `null` when the file holds none. */
  load(): Promise<unknown>;
  save(data: unknown): Promise<void>;
}

/**
 * Store of the values that belong to one machine and one vault, kept outside the data file of the
 * plugin, such as the local storage of Obsidian for the vault.
 */
export interface MachineStore {
  /** Value stored under `key`, or `null` when the store holds none. */
  load(key: string): unknown;
  save(key: string, value: unknown): void;
}

/** Resolves the schema binding of an instance, including any configured schema registry. */
export interface BindingResolver {
  resolve(path: string, text: string): Promise<BindingResult>;
}

/**
 * Loads a schema file with every schema file that its references reach; raises `SchemaError`
 * when a file is missing or malformed, or when a reference designates no schema.
 */
export interface SchemaLoader {
  load(path: string): Promise<SchemaSet>;
}

/** Mapping of the configured schema registry from absolute `$id` strings to vault paths. */
export type ResourceMapping =
  | {
      readonly status: "available";
      readonly registryPath: string;
      /** Vault paths named directly by `schemas` or `resources`. */
      readonly schemaPaths: readonly string[];
      /** Each absolute `$id`, exactly as written in its schema file, with the vault path of that file. */
      readonly resources: ReadonlyMap<string, string>;
    }
  | {
      readonly status: "unavailable";
      /** Why no mapping is available, such as `the registry \`specs/schemas.yml\` is absent`. */
      readonly reason: string;
      /** Vault path of the configured registry, when the settings name one inside the vault. */
      readonly registryPath?: string;
    };

/**
 * Locates the schema file of an absolute `$id` through the key `resources` of the configured
 * schema registry, so that a `$ref` by absolute URI never reaches the network.
 */
export interface SchemaResources {
  /** Mapping read at each call, so a change of the registry applies to the next load. */
  resources(): Promise<ResourceMapping>;
}

/** Validator of instances against the schemas of one schema set, compiled once. */
export interface InstanceValidator {
  /** Errors of `instance`, in the order of the validator. */
  validate(instance: JsonValue): readonly ValidatorError[];
}

/**
 * Compiles a schema set for a JSON Schema validator of draft 2020-12 that accepts the keywords
 * prefixed `x-`; raises `SchemaCompileError` when the validator refuses a schema.
 */
export interface SchemaValidator {
  compile(schemas: SchemaSet): InstanceValidator;
}

/** One Python function admitted under a checker name by the plugin settings. */
export interface CustomCheckerRegistration {
  readonly name: string;
  /** Importable module name or absolute path of a Python module. */
  readonly module: string;
  readonly function: string;
  /**
   * Glob patterns of the logical schema identifiers, such as `project:*`, whose instances the
   * checker checks as a whole without a rule declared by the schema; empty or absent otherwise.
   */
  readonly schemas?: readonly string[];
  /** Keyword arguments of each call made for `schemas`, which declare no rule to carry them. */
  readonly arguments?: Readonly<Record<string, JsonValue>>;
}

/**
 * Module and function that the checker runner provides: a registration naming them runs the
 * command of its argument `command` at each call, and reads the SARIF findings log of that command.
 */
export const FINDINGS_LOG_CHECKER = {
  module: "ekphrasis_findings",
  function: "findings_log",
} as const;

/**
 * Module and function provided by the checker runner for comparing a stored source-state token
 * with the single-line output of a configured project command.
 */
export const SOURCE_STATE_CHECKER = {
  module: "ekphrasis_commands",
  function: "source_state",
} as const;

/** JSON input supplied to one registered custom checker. */
export interface CustomCheckerCall {
  readonly checker: string;
  readonly value: JsonValue;
  readonly instance: JsonValue;
  readonly path: string;
  readonly file: string;
  readonly arguments: Readonly<Record<string, JsonValue>>;
}

/** Issue returned by a custom checker; a string stays at the declaring field. */
export type CustomCheckerIssue = string | LocatedCheckerIssue;

/** Restrict records of the named contracts at one field, leaving other contracts available. */
export interface ChoiceScope {
  readonly contracts: readonly string[];
  readonly records: readonly string[];
}

/** Context reported by a custom checker beside its issues, without becoming an issue itself. */
export interface CustomCheckerContext {
  readonly kind: "context";
  readonly choice_scope?: ChoiceScope;
  /** Field to which the context belongs and an optional destination in another record. */
  readonly path?: string;
  readonly target?: Target;
  readonly label: string;
  readonly value: string;
  readonly description?: string;
  /** Further statements of the checker, each displayed under its name as written. */
  readonly properties?: CheckerProperties;
}

/** One item returned by a custom checker. */
export type CustomCheckerItem = CustomCheckerIssue | CustomCheckerContext;

/** Checker context prepared for display in a validation report. */
export interface CheckerContext {
  readonly checker: string;
  readonly choiceScope?: ChoiceScope;
  readonly path?: string;
  readonly target?: Target;
  readonly label: string;
  readonly value: string;
  readonly description?: string;
  readonly properties?: CheckerProperties;
}

/**
 * Statements of a checker about one issue or one context, by name. The names and the values are
 * those of the checker, so the form displays each one as written and interprets none.
 */
export type CheckerProperties = Readonly<Record<string, string>>;

/**
 * Issue located by its checker: by a field path, by a JSON Pointer, or by the name of the logical
 * location of a findings log. The optional keys carry what the checker states about the issue,
 * which the form displays unchanged.
 */
export interface LocatedCheckerIssue {
  readonly message: string;
  /** Field path from the root of the instance; one of the four location keys is present. */
  readonly path?: string;
  /** JSON Pointer (RFC 6901) from the root of the instance. */
  readonly pointer?: string;
  /** Name of a logical location of a findings log, `<resource>` or `<resource>#<locus>`. */
  readonly location?: string;
  /** Location of another form, such as a typed locus, which designates no field. */
  readonly locus?: string;
  /** JSON Pointer of the field whose value or presence activates this issue. */
  readonly controlled_by?: string;
  readonly severity: Severity;
  /** Offending content that separates two issues of one rule at one place. */
  readonly discriminator?: string;
  readonly rule?: string;
  readonly source_file?: string;
  readonly properties?: CheckerProperties;
}

/** Persistent process that invokes only the Python functions registered at construction. */
export interface CustomCheckerRunner {
  call(input: CustomCheckerCall): Promise<readonly CustomCheckerItem[]>;
  /** Stop the current process so the next call imports every registered module again. */
  restart(): Promise<void>;
  close(): Promise<void>;
}

/** Runs a configured producer command and returns the vault path of its generated YAML file. */
export interface GeneratedViewRunner {
  run(command: readonly string[], target: string): Promise<string>;
}

/**
 * Resolution of the records of the vault named by a link, as the decision on record identifiers
 * places it behind a port. The read package of Anagraphe resolves each target.
 */
export interface RecordIdentifiers {
  /**
   * Resolution of `target` among the records of the vault, or `null` while the records are not
   * read yet. A target naming no repository names a record of the vault.
   */
  resolve(target: Target): Resolution | null;
  /** Destination of a link holding `target`, or `null` while the records are not read yet. */
  destination(target: Target): TargetDestination | null;
  /** Identifier of the record at the vault path `path`, or `null` when it holds no valid one. */
  identifierOf(path: string): string | null;
  /**
   * Why a target naming no record may still name a retired identifier, since the record registry
   * is invalid and the index follows none; `null` otherwise.
   */
  registryDefect(): string | null;
}

/**
 * Where a link holding a logical target leads: the file of its record, at the subpath of its unit
 * (empty for the whole record), or the reason why it leads nowhere.
 */
export type TargetDestination =
  | {
      readonly status: "found";
      readonly path: string;
      readonly subpath: string;
      readonly unit?: {
        readonly contract: string;
        readonly collection: string;
        readonly fields: Readonly<Record<string, string>>;
      };
    }
  /** The target names another repository, whose records the vault does not hold. */
  | { readonly status: "unverified"; readonly repository: string }
  /** The target names the vault itself, and no record. */
  | { readonly status: "repository" }
  /**
   * No record holds the identifier, with the cause when the record registry is invalid, so that
   * a retired identifier may be the reason.
   */
  | { readonly status: "unknown"; readonly identifier: string; readonly cause?: string }
  /** The record registry retires the identifier, and no record holds its successor. */
  | { readonly status: "retired"; readonly identifier: string }
  | { readonly status: "duplicate"; readonly identifier: string; readonly paths: readonly string[] }
  /** The record holds no unit of that identifier, or several. */
  | {
      readonly status: "unknown-unit" | "ambiguous-unit";
      readonly path: string;
      readonly unit: string;
    };

/**
 * Entries of the records of the vault named by a reference, or `null` while the records are not
 * read yet, so that no value is reported for an entry that the index has not seen.
 */
export type ReferenceLookup = (reference: EntryReference) => ReferenceEntries | null;

/**
 * Destination of a link holding a logical target, or `null` while the records of the vault are not
 * read yet, as {@link RecordIdentifiers.destination} answers it.
 */
export type TargetLookup = (target: Target) => TargetDestination | null;

/** Live units admitted by the contracts of a field, excluding the current file. */
export type TargetChoices = (
  contracts: readonly string[],
  from: string,
  scopes?: readonly ChoiceScope[],
) => readonly Target[] | null;

/** Writer of links in the link format set in the host, Markdown link or wikilink. */
export interface LinkFormatter {
  /**
   * Text of a link to the file at the vault path `path`, with `subpath` (empty, or starting with
   * `#`) and the displayed text `alias` (empty for the default text of the host).
   */
  linkTo(path: string, subpath: string, alias: string): string;
}
