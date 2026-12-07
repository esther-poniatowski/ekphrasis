/**
 * Adapters of the ports of the read package of Anagraphe, `@anagraphe/read`, over the services of
 * ekphrasis. The package owns the reading of logical targets, identifiers and units; these
 * adapters supply only what ekphrasis decides: the binding of a record to its schema, and the
 * loading of a schema with every document that its references reach. The file source of the
 * package is the file source of ekphrasis, whose method `read` has the same contract.
 *
 * Each adapter holds one port. The binding adapter applies the binding of ekphrasis, its modeline,
 * its path rules and its binding key, and keeps one rule of that binding: a record bound by its
 * binding key follows its schema only when the schema declares the same constant under that key.
 */
import {
  INVALID_IDENTIFIER_DECLARATION,
  readDeclarations,
  type BindingResolver as RecordBindingPort,
  type LoadedSchema,
  type RecordBinding,
  type SchemaLoader as SchemaLoadingPort,
  type SchemaLoading,
} from "@anagraphe/read";
import {
  declaredContract,
  extensionOf,
  parseReference,
  SchemaView,
  type SchemaIssue,
  type SchemaSet,
} from "../domain";
import { SchemaError } from "../errors";
import type { BindingService } from "./binding-service";
import type { SchemaLoader } from "./protocols";
import type { EkphrasisSettings } from "./settings";

/** Extensions of the files that ekphrasis binds to a schema. */
const BOUND_EXTENSIONS: ReadonlySet<string> = new Set(["yaml", "yml"]);

/** Binding of a file that follows no schema and names no contract. */
const UNBOUND: RecordBinding = { contract: null, schema: null, dependencies: [] };

/** The documents of a schema set, as the read package walks them. */
export function loadedSchemaOf(schemas: SchemaSet): LoadedSchema {
  return {
    root: schemas.rootPath,
    document: (key) => schemas.document(key),
    locate: (address, from) => {
      const document = parseReference(address, from)?.document ?? null;
      return document === null ? null : schemas.documentPath(document);
    },
    dependencies: schemas.dependencies,
  };
}

/**
 * Defects of the declarations `x-identifier` of `schemas`, as the read package reports them,
 * located at the root of the form.
 */
export function identifierDefects(schemas: SchemaSet): SchemaIssue[] {
  return readDeclarations(loadedSchemaOf(schemas))
    .problems.filter((problem) => problem.kind === INVALID_IDENTIFIER_DECLARATION)
    .map((problem) => ({
      path: "",
      message: `The schema \`${problem.document}\` declares an invalid identifier at \`${problem.pointer}\`: ${problem.detail}.`,
    }));
}

/** Outcome of a load of a schema set by the schema loader of ekphrasis. */
type SetLoading =
  | { readonly status: "loaded"; readonly schemas: SchemaSet }
  | { readonly status: "failed"; readonly error: SchemaError };

/**
 * Schema loading for the read package, over the schema loader of ekphrasis. A `SchemaError`
 * becomes a failed load, whose dependencies name the files whose change may repair it. Each schema
 * set is loaded once, until a change of one of its files.
 */
export class SchemaLoadingAdapter implements SchemaLoadingPort {
  private readonly loads = new Map<string, Promise<SetLoading>>();

  constructor(private readonly schemas: SchemaLoader) {}

  async load(schema: string): Promise<SchemaLoading> {
    const loading = await this.loadSet(schema);
    if (loading.status === "loaded") {
      return { status: "loaded", schema: loadedSchemaOf(loading.schemas) };
    }
    const { error } = loading;
    return {
      status: "failed",
      reason: error.message,
      dependencies: dependenciesOf(schema, loading),
    };
  }

  /** The schema set of the root file `schema`, loaded once until a change of its files. */
  loadSet(schema: string): Promise<SetLoading> {
    let loading = this.loads.get(schema);
    if (loading === undefined) {
      loading = this.schemas.load(schema).then(
        (schemas): SetLoading => ({ status: "loaded", schemas }),
        (error: unknown): SetLoading => {
          if (error instanceof SchemaError) return { status: "failed", error };
          throw error;
        },
      );
      this.loads.set(schema, loading);
    }
    return loading;
  }

  /** Forgets every schema set that the file at `path` may change. */
  async forget(path: string): Promise<void> {
    for (const [schema, loading] of [...this.loads]) {
      const dependencies = await loading.then(
        (loaded) => dependenciesOf(schema, loaded),
        () => [schema],
      );
      if (dependencies.includes(path)) this.loads.delete(schema);
    }
  }

  /** Forgets every schema set. */
  clear(): void {
    this.loads.clear();
  }
}

/** Vault paths whose change can change the outcome of a load of the schema `schema`. */
function dependenciesOf(schema: string, loading: SetLoading): readonly string[] {
  if (loading.status === "loaded") return [schema, ...loading.schemas.dependencies];
  const { error } = loading;
  return [...new Set([schema, error.schemaPath, ...error.dependencies])];
}

/**
 * Binding of the records of the vault for the read package, through the binding of ekphrasis. A
 * YAML file follows the schema that its modeline, its binding key or a path rule names; any other
 * file follows no schema, so the package reads its default identifier. The contract of a record is
 * the value of its binding key; a record bound otherwise names no contract.
 */
export class RecordBindingAdapter implements RecordBindingPort {
  /** Dependencies last returned for each file, with the schema files read to bind it. */
  private readonly bound = new Map<string, readonly string[]>();

  constructor(
    private readonly bindings: BindingService,
    private readonly schemas: SchemaLoadingAdapter,
    private readonly settings: () => EkphrasisSettings,
  ) {}

  async bind(path: string, text: string): Promise<RecordBinding> {
    const binding = await this.bindingOf(path, text);
    this.bound.set(path, binding.dependencies);
    return binding;
  }

  /** Vault paths of the files whose last binding depends on the file at `path`. */
  dependents(path: string): string[] {
    return [...this.bound]
      .filter(([, dependencies]) => dependencies.includes(path))
      .map(([file]) => file);
  }

  /** Forgets the last binding of the file at `path`, deleted. */
  forget(path: string): void {
    this.bound.delete(path);
  }

  private async bindingOf(path: string, text: string): Promise<RecordBinding> {
    if (!BOUND_EXTENSIONS.has(extensionOf(path))) return UNBOUND;
    const result = await this.bindings.resolve(path, text);
    if (result.status !== "bound") {
      const registry = result.registryPath;
      return { ...UNBOUND, dependencies: registry === undefined ? [] : [registry] };
    }
    const { binding } = result;
    const registry = binding.registryPath === undefined ? [] : [binding.registryPath];
    if (binding.source !== "schema-field") {
      return { contract: null, schema: binding.schemaPath, dependencies: registry };
    }
    // A record bound by its binding key follows its schema only when the schema declares the
    // same constant under that key; otherwise it is read as unbound.
    const loading = await this.schemas.loadSet(binding.schemaPath);
    const dependencies = [...registry, ...dependenciesOf(binding.schemaPath, loading)];
    const declared =
      loading.status === "loaded"
        ? declaredContract(SchemaView.root(loading.schemas), this.settings().bindingKey)
        : undefined;
    if (declared !== binding.reference) return { ...UNBOUND, dependencies };
    return { contract: binding.reference, schema: binding.schemaPath, dependencies };
  }
}
