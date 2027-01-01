/**
 * Use case that keeps the index of the records of the vault, and answers the links that name a
 * record: a logical target, or a field link by identifier.
 *
 * The live index of the read package of Anagraphe, `RepositoryIndex`, reads every record: its
 * identifier, its contracts and its units, the record registry of the vault, and the resolution of
 * a target against them. Ekphrasis supplies the ports of the package through its adapters, and
 * the record registry and the identity of the vault through the configuration named by the setting
 * *Anagraphe configuration*. A file matched by the setting *Excluded paths* stays out of the index.
 *
 * The same service keeps the value of each record bound through its binding key, under its
 * logical contract, so the entries that a field of kind `reference` names are read without reading
 * the files again. Until the first build completes, a reference receives no entries and a target
 * no destination. A listener learns when the entries of a reference or the destination of a target
 * already asked for change, so the open forms can check again.
 *
 * The host reports each creation, change, rename and deletion of a file, and each change of a
 * file on which a record depends, such as a schema or the schema registry. A change of the path
 * rules or of the configuration of Anagraphe calls for a rebuild.
 *
 * The service also lists the problems of the index, so that the host reports each to the user
 * instead of reading past it silently. The records that the index reads without the schema that
 * their binding names: a record bound by its binding key whose schema declares another constant
 * under that key, a record whose binding does not resolve, and a record whose schema the index
 * records as unreadable. The defects that the index records: an invalid record registry, a
 * record that cannot be parsed, the defects of the identifiers and the units of a record, an
 * identifier that several records hold, and the other defects of a schema, each
 * with the records that follow the schema.
 */
import {
  admits,
  IDENTIFIER_KEY,
  RepositoryIndex,
  UNREADABLE_SCHEMA,
  valuesAt,
  type KeyPath,
  type RecordReading,
  type Resolution,
  type SchemaProblem,
  type Target,
} from "@anagraphe/read";
import {
  EntryIndex,
  asJsonValue,
  exclusionOf,
  instanceValue,
  printSubpath,
  type EntryReference,
  type JsonValue,
  type ReferenceEntries,
  type YamlNode,
} from "../domain";
import { YamlParseError } from "../errors";
import {
  RecordBindingAdapter,
  SchemaLoadingAdapter,
  type ContractMismatch,
  type InvalidBinding,
} from "./anagraphe-adapters";
import { BindingService } from "./binding-service";
import {
  byPath,
  CONTRACT_MISMATCH,
  duplicateProblem,
  INVALID_BINDING,
  problemKey,
  recordProblems,
  registryCause,
  registryProblem,
  schemaProblem,
  withoutFinalMark,
  type IndexProblem,
} from "./index-problems";
import type {
  ChoiceScope,
  DocumentParser,
  FileSource,
  RecordIdentifiers,
  SchemaLoader,
  TargetDestination,
} from "./protocols";
import {
  readRecordRegistry,
  readRepositoryConfiguration,
  type RepositoryConfiguration,
} from "./repository-configuration";
import type { EkphrasisSettings } from "./settings";

/** Reference asked for by a form, with the entries last answered, compared as JSON text. */
interface QueriedReference {
  readonly reference: EntryReference;
  answer: string;
}

/** Target asked for by a form, with the destination last answered, compared as JSON text. */
interface QueriedTarget {
  readonly target: Target;
  answer: string;
}

const NO_CONFIGURATION: RepositoryConfiguration = {
  registry: null,
  repository: null,
  problem: null,
};

export class RecordIndexService implements RecordIdentifiers {
  private readonly schemaLoading: SchemaLoadingAdapter;
  private readonly binding: RecordBindingAdapter;
  private configuration = NO_CONFIGURATION;
  private index: RepositoryIndex;
  /** Records bound through their binding key, from which references read their entries. */
  private readonly entries = new EntryIndex();
  /**
   * Number of the latest reading of the entries of each file, drawn from one counter, so a reading
   * that completes after a later one, a removal or a rebuild, records nothing.
   */
  private readonly generations = new Map<string, number>();
  private counter = 0;
  /** Whether a build of the whole index has completed, and no rebuild runs. */
  private ready = false;
  private readonly queried = new Map<string, QueriedReference>();
  private readonly queriedTargets = new Map<string, QueriedTarget>();
  private readonly linkedContracts = new Set<string>();
  private targetChoicesRead = false;
  private readonly listeners = new Set<() => void>();
  /** Vault paths of the files given to the index, outside the excluded paths. */
  private readonly indexed = new Set<string>();
  /** Keys of the problems of the index last answered as new. */
  private reported = new Set<string>();
  /** Configuration problem of the last answer of `newConfigurationProblem`. */
  private reportedConfiguration: string | null = null;

  /**
   * @param folder Name of the folder of the vault, from which the identity of the vault derives
   *   when its configuration declares no identifier.
   */
  constructor(
    private readonly parser: DocumentParser,
    private readonly files: FileSource,
    schemas: SchemaLoader,
    private readonly settings: () => EkphrasisSettings,
    private readonly folder: () => string | null,
  ) {
    this.schemaLoading = new SchemaLoadingAdapter(schemas);
    this.binding = new RecordBindingAdapter(
      new BindingService(files, settings),
      this.schemaLoading,
      settings,
    );
    this.index = this.createIndex();
  }

  /**
   * Why the configuration of Anagraphe was not read whole at the last rebuild, or why the vault has
   * no identity; `null` otherwise.
   */
  get configurationProblem(): string | null {
    return this.configuration.problem;
  }

  /**
   * Vault path of the record registry, `null` when the vault declares none. The host follows the
   * changes of that file even when its events leave out a hidden file.
   */
  get registryPath(): string | null {
    return this.configuration.registry;
  }

  /**
   * Configuration problem of the last rebuild when the previous answer of this method held
   * another one, so that the host reports each problem once while it lasts; `null` otherwise.
   */
  newConfigurationProblem(): string | null {
    const { problem } = this.configuration;
    const fresh = problem !== this.reportedConfiguration ? problem : null;
    this.reportedConfiguration = problem;
    return fresh;
  }

  /** Whether the file at `path` is the configuration of Anagraphe, whose change needs a rebuild. */
  configures(path: string): boolean {
    const configuration = this.settings().anagrapheConfiguration;
    return configuration !== "" && configuration === path;
  }

  resolve(target: Target): Resolution | null {
    return this.ready ? this.index.resolve(target) : null;
  }

  /**
   * Destination of a link holding `target`, or `null` until a build of the whole index completes.
   * The target is remembered, so a later change of its destination reaches the listeners.
   */
  destination(target: Target): TargetDestination | null {
    if (!this.ready) return null;
    const destination = this.destinationOf(target);
    this.queriedTargets.set(JSON.stringify(target), {
      target,
      answer: JSON.stringify(destination),
    });
    return destination;
  }

  /** Read only an unambiguous record of the requested contract. */
  linkedRecord(target: Target, contract: string): JsonValue | null {
    this.linkedContracts.add(contract);
    const result = this.resolve(target);
    if (
      result?.status !== "resolved" ||
      result.record.contract !== contract ||
      result.unit === "unknown-unit" ||
      result.unit === "ambiguous-unit"
    )
      return null;
    return asJsonValue(result.record.data);
  }

  /** Unique record units available for selection through the live Anagraphe index. */
  targetChoices(
    contracts: readonly string[],
    from: string,
    scopes: readonly ChoiceScope[] = [],
  ): readonly Target[] | null {
    if (!this.ready) return null;
    this.targetChoicesRead = true;
    const choices: Target[] = [];
    for (const path of [...this.indexed].sort()) {
      if (path === from) continue;
      const record = this.index.record(path);
      if (record?.identifier.status !== "valid") continue;
      if (contracts.length > 0 && !admits(contracts, record.contracts)) continue;
      const id = record.identifier.value;
      if (
        scopes.some(
          (scope) =>
            (scope.contracts.length === 0 || admits(scope.contracts, record.contracts)) &&
            (!scope.records.includes(id) ||
              (scope.repository !== undefined &&
                scope.repository !== this.configuration.repository)),
        )
      )
        continue;
      if (this.index.pathsOf(id).length !== 1) continue;
      const limits = scopes.filter((scope) => scope.targets !== undefined);
      const allowed = (unit?: string) =>
        limits.every((scope) =>
          scope.targets?.some(
            (target) =>
              target.id === id &&
              target.unit === unit &&
              (target.repository === undefined ||
                target.repository === this.configuration.repository),
          ),
        );
      if (limits.length && allowed()) choices.push({ id });
      const counts = new Map<string, number>();
      for (const unit of record.units) counts.set(unit, (counts.get(unit) ?? 0) + 1);
      for (const [unit, count] of counts)
        if (count === 1 && allowed(unit)) choices.push({ id, unit });
    }
    return choices;
  }

  identifierOf(path: string): string | null {
    return this.index.identifierOf(path);
  }

  /**
   * Entries named by `reference` in the records of the vault, or `null` until a build of the
   * whole index completes. The reference is remembered, so a later change of its entries reaches
   * the listeners.
   */
  referenceEntries(reference: EntryReference): ReferenceEntries | null {
    if (!this.ready) return null;
    const entries = this.entries.entries(reference);
    this.queried.set(JSON.stringify(reference), { reference, answer: JSON.stringify(entries) });
    return entries;
  }

  /**
   * Why a target naming no record may still name a retired identifier: the record registry is
   * invalid, so the index follows none; `null` otherwise.
   */
  registryDefect(): string | null {
    const { registry } = this.configuration;
    if (registry === null || this.index.registry.problems.length === 0) return null;
    return registryCause(registry);
  }

  /**
   * Problems of the index, sorted by the path of their file. Each problem names its file and the
   * defect: a record read without the schema that its binding names, with the reason why the index
   * reads its default identifier, an invalid record registry, a record that cannot be parsed, a
   * defect of the identifiers or the units of a record, an identifier that several records hold, or another defect of a schema, with the records that follow it.
   */
  async indexProblems(): Promise<IndexProblem[]> {
    const { bindingKey } = this.settings();
    const indexed = (path: string): boolean => this.index.record(path) !== undefined;
    const mismatches = this.binding
      .mismatches()
      .filter(({ path }) => indexed(path))
      .map((mismatch) => mismatchProblem(mismatch, bindingKey));
    const invalid = this.binding
      .invalidBindings()
      .filter(({ path }) => indexed(path))
      .map(invalidProblem);
    const schemaProblems = await this.index.schemaProblems();
    const unreadable = schemaProblems
      .filter((problem) => problem.kind === UNREADABLE_SCHEMA)
      .flatMap((problem) =>
        this.binding
          .followers(problem.document)
          .filter(indexed)
          .map((path) => unreadableProblem(path, problem)),
      );
    const records = [...this.indexed].flatMap((path) => {
      const record = this.index.record(path);
      if (record === undefined) return [];
      const holders = this.index.pathsOf(this.index.identifierOf(path) ?? "");
      const duplicate = duplicateProblem(record, holders);
      return duplicate === null ? recordProblems(record) : [...recordProblems(record), duplicate];
    });
    const schemas = await this.schemaDefects(
      schemaProblems.filter((problem) => problem.kind !== UNREADABLE_SCHEMA),
    );
    return byPath([
      ...mismatches,
      ...invalid,
      ...unreadable,
      ...this.registryProblems(),
      ...records,
      ...schemas,
    ]);
  }

  /**
   * Problems of the index absent from the previous answer of this method, so that the host reports
   * each problem once while it lasts. A problem is the same while its kind, its file, its schema and
   * its pointer stay the same.
   */
  async newIndexProblems(): Promise<IndexProblem[]> {
    const problems = await this.indexProblems();
    const keys = problems.map(problemKey);
    const fresh = problems.filter((_, position) => !this.reported.has(keys[position] ?? ""));
    this.reported = new Set(keys);
    return fresh;
  }

  /**
   * Calls `listener` after a build of the whole index, after each change of the entries of a
   * reference already asked for, and after each change of the destination of a target already
   * asked for. Returns the function that stops the calls.
   */
  onReferencesChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Reads the configuration of Anagraphe again, forgets every file and every schema, then indexes
   * the files at `paths` and the record registry.
   */
  async rebuild(paths: readonly string[]): Promise<void> {
    this.ready = false;
    this.entries.clear();
    this.generations.clear();
    this.schemaLoading.clear();
    this.configuration = await readRepositoryConfiguration(
      this.files,
      this.settings().anagrapheConfiguration,
      this.folder(),
    );
    this.index = this.createIndex();
    const records = paths.filter((path) => !this.excluded(path));
    this.indexed.clear();
    records.forEach((path) => this.indexed.add(path));
    await this.index.rebuild(records);
    await Promise.all(records.map((path) => this.readEntries(path)));
    this.ready = true;
    this.listeners.forEach((listener) => listener());
  }

  /** Indexes the file at `path`, created or changed. */
  async indexFile(path: string): Promise<void> {
    if (this.excluded(path)) {
      this.removeFile(path);
      return;
    }
    this.indexed.add(path);
    await this.index.indexFile(path);
    this.changed(await this.readEntries(path));
  }

  /** Forgets the file at `path`, deleted. */
  removeFile(path: string): void {
    this.nextGeneration(path);
    this.indexed.delete(path);
    this.index.removeFile(path);
    this.binding.forget(path);
    const before = this.entries.contractOf(path);
    this.entries.remove(path);
    this.changed([before]);
  }

  /**
   * Moves the file from `oldPath` to `newPath`, then indexes it again, since its new path may
   * match another path rule.
   */
  async renameFile(oldPath: string, newPath: string): Promise<void> {
    this.removeFile(oldPath);
    await this.indexFile(newPath);
  }

  /**
   * Indexes again every record whose binding or schema depends on the file at `path`, created,
   * changed, renamed or deleted, such as a schema file or the schema registry.
   */
  async dependencyChanged(path: string): Promise<void> {
    const dependents = this.binding.dependents(path);
    await this.schemaLoading.forget(path);
    await this.index.dependencyChanged(path);
    const contracts = await Promise.all(dependents.map((file) => this.readEntries(file)));
    this.changed(contracts.flat());
  }

  /**
   * Problem of each schema defect of `problems`, once, with the indexed records whose schema is
   * the document of the defect or refers to it.
   */
  private async schemaDefects(problems: readonly SchemaProblem[]): Promise<IndexProblem[]> {
    const roots = await Promise.all(
      this.binding.followedSchemas().map(async (root) => ({
        root,
        dependencies: await this.schemaLoading.dependencies(root),
      })),
    );
    const unique = new Map(problems.map((problem) => [JSON.stringify(problem), problem]));
    return [...unique.values()].map((problem) => {
      const followers = roots
        .filter(({ dependencies }) => dependencies.includes(problem.document))
        .flatMap(({ root }) => this.binding.followers(root))
        .filter((path) => this.index.record(path) !== undefined)
        .sort();
      return schemaProblem(problem, followers);
    });
  }

  /** Problem of the record registry, when the index records defects of it. */
  private registryProblems(): IndexProblem[] {
    const { registry } = this.configuration;
    const { problems } = this.index.registry;
    return registry === null || problems.length === 0 ? [] : [registryProblem(registry, problems)];
  }

  private createIndex(): RepositoryIndex {
    const { registry, repository } = this.configuration;
    const files = {
      read: (path: string): Promise<string | null> =>
        path === registry ? readRecordRegistry(this.files, path) : this.files.read(path),
    };
    return new RepositoryIndex(
      { files, bindings: this.binding, schemas: this.schemaLoading },
      { registry, repository },
    );
  }

  private excluded(path: string): boolean {
    return exclusionOf(path, this.settings().excludedPaths) !== null;
  }

  private nextGeneration(path: string): number {
    this.counter += 1;
    this.generations.set(path, this.counter);
    return this.counter;
  }

  /**
   * Reads again the value of the record at `path` when the index binds it to a contract, and
   * returns its contracts before and after the reading, or none when a later reading supersedes it.
   */
  private async readEntries(path: string): Promise<(string | null)[]> {
    const generation = this.nextGeneration(path);
    const contract = this.index.record(path)?.contract ?? null;
    const value = contract === null ? null : await this.valueOf(path);
    if (this.generations.get(path) !== generation) return [];
    const record = contract === null || value === null ? null : { contract, value };
    const before = this.entries.contractOf(path);
    this.entries.declare(path, record);
    return [before, record?.contract ?? null];
  }

  /** Value of the YAML file at `path`, as the form reads it, or `null` when it fails to parse. */
  private async valueOf(path: string): Promise<JsonValue | null> {
    const text = await this.files.read(path);
    if (text === null) return null;
    let tree: YamlNode;
    try {
      tree = this.parser.parse(text);
    } catch (error) {
      if (error instanceof YamlParseError) return null;
      throw error;
    }
    return instanceValue(tree);
  }

  /** Destination of `target` in the current index, following a renamed identifier. */
  private destinationOf(target: Target): TargetDestination {
    const resolution = this.index.resolve(target);
    switch (resolution.status) {
      case "unverified":
        return { status: "unverified", repository: resolution.repository };
      case "repository":
        return { status: "repository" };
      case "unknown": {
        const cause = this.registryDefect();
        const { identifier } = resolution;
        return cause === null
          ? { status: "unknown", identifier }
          : { status: "unknown", identifier, cause };
      }
      case "retired":
        return { status: "retired", identifier: resolution.identifier };
      case "duplicate":
        return {
          status: "duplicate",
          identifier: resolution.identifier,
          paths: resolution.paths,
        };
      case "renamed":
      case "resolved": {
        const found = resolution.status === "renamed" ? resolution.resolution : resolution;
        const unit = resolution.status === "renamed" ? resolution.target.unit : target.unit;
        if (found.status === "duplicate") {
          return { status: "duplicate", identifier: found.identifier, paths: found.paths };
        }
        if (found.unit === "unknown-unit" || found.unit === "ambiguous-unit") {
          return { status: found.unit, path: found.path, unit: unit ?? "" };
        }
        const details = unit === undefined ? { subpath: "" } : unitDetails(found.record, unit);
        return { status: "found", path: found.path, ...details };
      }
    }
  }

  /**
   * Notifies the listeners when the entries of a reference already asked for, among those of the
   * logical contracts `contracts`, or the destination of a target already asked for, differ from
   * the answer last given. An instance checker can also read other saved records,
   * even when a change leaves their addresses intact.
   */
  private changed(contracts: readonly (string | null)[]): void {
    if (!this.ready) return;
    const entries = this.entriesChanged(contracts);
    const targets = this.targetsChanged();
    if (
      entries ||
      targets ||
      this.targetChoicesRead ||
      (contracts.some((contract) => contract !== null) &&
        this.settings().customCheckers.some(({ schemas }) => schemas && schemas.length > 0)) ||
      contracts.some((contract) => contract !== null && this.linkedContracts.has(contract))
    )
      this.listeners.forEach((listener) => listener());
  }

  private entriesChanged(contracts: readonly (string | null)[]): boolean {
    let changed = false;
    for (const queried of this.queried.values()) {
      if (!contracts.includes(queried.reference.schema)) continue;
      const answer = JSON.stringify(this.entries.entries(queried.reference));
      if (answer === queried.answer) continue;
      queried.answer = answer;
      changed = true;
    }
    return changed;
  }

  private targetsChanged(): boolean {
    let changed = false;
    for (const queried of this.queriedTargets.values()) {
      const answer = JSON.stringify(this.destinationOf(queried.target));
      if (answer === queried.answer) continue;
      queried.answer = answer;
      changed = true;
    }
    return changed;
  }
}

/** Problem of a record left unbound by `mismatch`, under the binding key `bindingKey`. */
function mismatchProblem(mismatch: ContractMismatch, bindingKey: string): IndexProblem {
  const { path, contract, schema, declared } = mismatch;
  const written = declared === undefined ? "no constant" : `the constant \`${String(declared)}\``;
  return {
    kind: CONTRACT_MISMATCH,
    path,
    schema,
    pointer: "",
    message:
      `The index reads the record \`${path}\` as unbound, and takes its identifier from the ` +
      `default key \`${IDENTIFIER_KEY}\`, since the record names the contract \`${contract}\` ` +
      `under \`${bindingKey}\`, while its schema \`${schema}\` declares ${written} there.`,
  };
}

/** Problem of a record left unbound by its binding `invalid`, which does not resolve. */
function invalidProblem(invalid: InvalidBinding): IndexProblem {
  const { path, reference, reason } = invalid;
  return {
    kind: INVALID_BINDING,
    path,
    schema: null,
    pointer: "",
    message:
      `The index reads the record \`${path}\` as unbound, and takes its identifier from the ` +
      `default key \`${IDENTIFIER_KEY}\`, since its binding \`${reference}\` does not resolve: ` +
      `${withoutFinalMark(reason)}.`,
  };
}

/** Problem of the record at `path`, whose schema the index records as unreadable by `problem`. */
function unreadableProblem(path: string, problem: SchemaProblem): IndexProblem {
  return {
    kind: UNREADABLE_SCHEMA,
    path,
    schema: problem.document,
    pointer: "",
    message:
      `The index reads the record \`${path}\` without its schema, and takes its identifier from ` +
      `the default key \`${IDENTIFIER_KEY}\`, since ${withoutFinalMark(problem.detail)}.`,
  };
}

/**
 * Subpath and unit metadata of a link opening the record `record` at its unit `unit`: the field path of the unit
 * that a declaration of units of its schema names, else the block anchor of a note; empty when the
 * unit is found nowhere.
 */
function unitDetails(record: RecordReading, unit: string) {
  for (const declaration of record.declarations?.units ?? []) {
    const field: KeyPath = declaration.identifier.map((name) => ({ kind: "property", name }));
    for (const { keys, value } of valuesAt(record.data, declaration.path)) {
      if (valuesAt(value, field)[0]?.value !== unit) continue;
      const subpath = printSubpath(keys);
      const fields =
        value !== null && typeof value === "object"
          ? Object.fromEntries(
              Object.entries(value).filter(
                (entry): entry is [string, string] => typeof entry[1] === "string",
              ),
            )
          : {};
      const collection = keys[0];
      if (record.contract && typeof collection === "string") {
        return {
          subpath,
          unit: {
            contract: record.contract,
            collection,
            fields,
          },
        };
      }
      return { subpath };
    }
  }
  return { subpath: record.format === "markdown" ? `#^${unit}` : "" };
}
