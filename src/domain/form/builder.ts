/**
 * Construction of the form model from a schema set and the parsed tree of an instance.
 */
import type { YamlNode, YamlPath } from "../model";
import { DEFAULT_BINDING_KEY } from "../schema/binding-key";
import { entryIdentifiers, referenceOf } from "../links/entry-reference";
import {
  FieldPathError,
  parseFieldPath,
  printFieldPath,
  readContracts,
  readTarget,
} from "@anagraphe/read";
import { instanceValue } from "../validation/instance-data";
import type { PropertySchema } from "../schema/schema-view";
import { SchemaView } from "../schema/schema-view";
import { isJsonObject, jsonEquals, type JsonValue } from "../schema/json";
import type { SchemaSet } from "../schema/schema-set";
import { UnfilledValues } from "../validation/unfilled";
import { effectiveEntries, resolveAliases } from "./entries";
import { ItemIdentities } from "./item-identities";
import { propertyLabel } from "./labels";
import { mergeProperties } from "../schema/field-walk";
import { readTargetCollections, readUnitChoices } from "./unit-choices";
import { alternativeFields } from "./templates";
import {
  choiceOptions,
  isGraphRole,
  isMappingKind,
  isScalarKind,
  isTreeRole,
  mixedTargetBranches,
  resolveKind,
  targetReferenceBranches,
  type FieldKind,
  type MappingKind,
  type ScalarKind,
  type SequenceKind,
} from "./kinds";
import type {
  ChoiceScope,
  ExtraEntry,
  FieldBase,
  Field,
  FieldLock,
  FormModel,
  MappingField,
  ScalarField,
  SchemaIssue,
  SequenceField,
} from "./model";

/**
 * Builds the form model of the instance `tree`, parsed from `source`, under `schemas`. The items
 * of sequences take their identifiers from `identities`, so a model rebuilt after a structural
 * commit keeps the identifier of each item.
 */
export function buildFormModel(
  schemas: SchemaSet,
  tree: YamlNode,
  source: string,
  identities: ItemIdentities = new ItemIdentities(),
  bindingKey: string = DEFAULT_BINDING_KEY,
  nullIsValue = false,
): FormModel {
  const root = SchemaView.root(schemas);
  const unfilled = new UnfilledValues(root.unfilledValues, nullIsValue);
  return new FormModelBuilder(source, identities, bindingKey, unfilled).build(root, tree);
}

/**
 * Bound on the nesting of absent templates (the next item of a sequence, the new entry of a
 * keyed mapping), so the templates of a recursive schema terminate.
 */
const MAX_TEMPLATE_DEPTH = 4;

/** Position of one field: its path, its schema, its node and the context set by its parent. */
interface FieldSite {
  readonly path: YamlPath;
  readonly identity: readonly string[];
  /** Number of absent templates among the ancestors of the field. */
  readonly templates: number;
  readonly label: string;
  readonly schema: SchemaView | null;
  readonly node: YamlNode | null;
  readonly required: boolean;
  readonly canSetNull?: boolean;
  readonly lock: FieldLock | null;
}

class FormModelBuilder {
  private readonly issues: SchemaIssue[] = [];
  private rootSchema: SchemaView | null = null;
  private rootValue: JsonValue = null;

  constructor(
    private readonly source: string,
    private readonly identities: ItemIdentities,
    private readonly bindingKey: string,
    private readonly unfilled: UnfilledValues,
  ) {}

  build(schema: SchemaView, tree: YamlNode): FormModel {
    this.rootSchema = schema;
    this.rootValue = instanceValue(tree);
    const root = this.field({
      path: [],
      identity: [],
      templates: 0,
      label: schema.title ?? "",
      schema,
      node: tree,
      required: true,
      lock: null,
    });
    return {
      title: schema.title,
      root,
      unfilled: this.unfilled,
      schemaIssues: this.issues,
      bindingKey: this.bindingKey,
    };
  }

  private field(site: FieldSite): Field {
    const { node, lock } = resolveAliases(site.node, site.lock);
    // A read-only ancestor passes its lock down through `site.lock`, which an alias would replace.
    const readOnly = site.lock === "read-only" || site.schema?.readOnly === true;
    const schema = this.schemaForValue(site.schema, node);
    const canSetNull =
      this.unfilled.nullIsValue && site.schema !== null && declaresNull(site.schema);
    const located = {
      ...site,
      schema,
      node,
      canSetNull,
      lock: readOnly ? ("read-only" as const) : lock,
    };
    const kind = this.kindOf(located);
    if (isScalarKind(kind)) return this.scalarField(located, kind);
    if (isMappingKind(kind)) return this.mappingField(located, kind);
    return this.sequenceField(located, kind);
  }

  /** Choose a branch by YAML shape when there is no dedicated control for the union. */
  private schemaForValue(schema: SchemaView | null, node: YamlNode | null): SchemaView | null {
    if (schema === null) return null;
    // A nullable address still has the target's properties and link metadata when empty.
    const options = schema.alternatives("anyOf");
    if (options.length === 2 && options.some((option) => option.types.join() === "null")) {
      const target = options.find((option) => option.isLogicalTarget);
      if (target) return SchemaView.conjoin([schema, target]);
    }
    if (resolveKind(schema).kind !== null) return schema;
    const branches = schema
      .oneOf()
      .filter((branch) => branch.types.some((type) => type !== "null"));
    const shape =
      node?.kind === "mapping"
        ? "object"
        : node?.kind === "sequence"
          ? "array"
          : node?.kind === "scalar" && node.value !== null
            ? typeof node.value
            : null;
    const matches =
      shape === null
        ? [draftBranch(branches)]
        : branches.filter(
            (branch) =>
              branch.types.includes(shape) ||
              (shape === "number" && branch.types.includes("integer")),
          );
    const branch = matches.length === 1 ? matches[0] : undefined;
    return branch === undefined ? schema : SchemaView.conjoin([schema, branch]);
  }

  private kindOf(site: FieldSite): FieldKind {
    if (site.schema === null) return kindOfNode(site.node);
    const { kind, unknownDeclaredKind } = resolveKind(site.schema);
    if (unknownDeclaredKind !== null) {
      this.issues.push({
        path: printFieldPath(site.path),
        message: `The keyword \`x-kind\` names no field kind: \`${unknownDeclaredKind}\`.`,
      });
    }
    return kind ?? kindOfNode(site.node);
  }

  private base(site: FieldSite, fits: boolean): FieldBase {
    this.reportComposition(site);
    return {
      rules: this.rulesOf(site),
      id: printFieldPath(site.path),
      path: site.path,
      key: site.identity.at(-1) ?? "",
      identity: site.identity,
      uid: printFieldPath(site.identity),
      label: site.label,
      ...(site.schema?.isLogicalTarget
        ? { logicalTarget: { label: site.schema.targetLinkLabel } }
        : {}),
      description: site.schema?.description ?? null,
      examples: site.schema?.examples ?? [],
      required: site.required,
      treeRole: this.treeRoleOf(site),
      graphRole: this.graphRoleOf(site),
      node: site.node,
      lock: site.lock,
      canSetNull: site.canSetNull === true,
      mismatch:
        fits || (site.canSetNull && site.node?.kind === "scalar" && site.node.value === null)
          ? null
          : this.textOf(site.node),
      unfilled: this.isUnfilled(site.node),
    };
  }

  /** Reports each defect of the keyword `x-composition` of `site`, which the form then ignores. */
  private reportComposition(site: FieldSite): void {
    for (const defect of site.schema?.compositionDefects ?? []) {
      this.issues.push({
        path: printFieldPath(site.path),
        message: `The keyword \`x-composition\` is ignored: ${defect}.`,
      });
    }
  }

  /** Valid tree role declared for `site`, with an issue for a name outside the closed vocabulary. */
  private treeRoleOf(site: FieldSite): FieldBase["treeRole"] {
    const role = site.schema?.declaredTreeRole ?? null;
    if (role === null || isTreeRole(role)) return role;
    this.issues.push({
      path: printFieldPath(site.path),
      message: `The keyword \`x-tree-role\` names no tree role: \`${role}\`.`,
    });
    return null;
  }

  /** Valid graph role declared for `site`, with an issue for a name outside the vocabulary. */
  private graphRoleOf(site: FieldSite): FieldBase["graphRole"] {
    const role = site.schema?.declaredGraphRole ?? null;
    if (role === null || isGraphRole(role)) return role;
    this.issues.push({
      path: printFieldPath(site.path),
      message: `The keyword \`x-graph-role\` names no graph role: \`${role}\`.`,
    });
    return null;
  }

  private scalarField(site: FieldSite, kind: ScalarKind): ScalarField {
    const node = site.node;
    const mixed = site.schema && mixedTargetBranches(site.schema);
    const branches =
      kind === "target-reference" && site.schema ? targetReferenceBranches(site.schema) : null;
    const external =
      mixed && site.schema
        ? SchemaView.conjoin([site.schema, mixed.target])
        : (branches?.target ??
          (kind === "target-reference" && site.schema?.isLogicalTarget ? site.schema : null));
    const target = node?.kind === "mapping" ? readTarget(instanceValue(node)) : null;
    const scalar =
      node === null ||
      node.kind === "scalar" ||
      (external !== null &&
        target?.ok === true &&
        target.target.id !== undefined &&
        (target.target.unit !== undefined || !external.required.has("unit")));
    const value = node?.kind === "scalar" ? node.value : null;
    const options =
      kind === "choice" && site.schema
        ? (choiceOptions(site.schema) ??
          this.localTargets(site.schema.declaredUnits).map((value) => ({
            value,
            title: null,
            description: null,
          })))
        : [];
    const rule = site.schema?.unitChoices;
    const unitChoices = rule === undefined ? null : readUnitChoices(rule, options);
    if (rule !== undefined && unitChoices === null) {
      this.issues.push({
        path: printFieldPath(site.path),
        message: "Invalid x-unit-choices declaration.",
      });
    }
    const base = this.base(mixed ? { ...site, schema: external } : site, scalar);
    const contracts = external ? this.targetContracts(external) : [];
    const collections = external?.targetCollections;
    const allowed =
      collections === undefined ? undefined : readTargetCollections(collections, contracts);
    if (allowed === null) {
      this.issues.push({
        path: printFieldPath(site.path),
        message: "Invalid x-target-collections declaration.",
      });
    }
    const records = external?.targetRecords;
    const scopes = records === undefined ? undefined : this.targetScopes(records, contracts);
    if (scopes === null) {
      this.issues.push({
        path: printFieldPath(site.path),
        message: "Invalid x-target-records declaration.",
      });
    }
    // A compact local reference has no external branch and therefore no selector.
    const local =
      branches?.local.declaredUnits ??
      (base.graphRole === "edge-source" || base.graphRole === "edge-target"
        ? site.schema?.declaredUnits
        : null);
    return {
      ...base,
      kind,
      value,
      options: options.filter((option) => !this.unfilled.has(option.value)),
      ...(unitChoices ? { unitChoices } : {}),
      ...(mixed && external
        ? {
            mixed: {
              textKind: mixed.textKind,
              requireUnit: external.required.has("unit"),
              allowRepository:
                !external.excludesKey("repository") &&
                !external
                  .properties()
                  .some(({ key, schema }) => key === "repository" && schema.rejectsAll),
            },
          }
        : {}),
      align: kind === "latex" && site.schema?.declaredAlign === "left" ? "left" : "center",
      reference: site.schema === null ? null : referenceOf(site.schema),
      ...(local == null && external === null
        ? {}
        : {
            targetReference: {
              local: this.localTargets(local ?? null),
              contracts,
              ...(allowed === undefined ? {} : { collections: allowed ?? new Map() }),
              ...(scopes === undefined ? {} : { scopes: scopes ?? [{ contracts, records: [] }] }),
            },
          }),
    };
  }

  private mappingField(site: FieldSite, kind: MappingKind): MappingField {
    const mapping = site.node?.kind === "mapping" ? site.node : null;
    const entries = mapping === null ? [] : effectiveEntries(mapping, site.lock);
    const schema = site.schema;
    const alternatives = kind === "alternatives" && schema !== null ? schema.oneOf() : [];
    const selected = selectAlternative(alternatives, new Set(entries.map((entry) => entry.key)));
    const chosen = selected === null ? null : (alternatives[selected] ?? null);
    const declared = mergeProperties(schema?.properties() ?? [], chosen?.properties() ?? []);
    const required = new Set([...(schema?.required ?? []), ...(chosen?.required ?? [])]);

    const byKey = new Map(entries.map((entry) => [entry.key, entry]));
    const declaredFields = (
      properties: readonly PropertySchema[],
      requiredKeys: ReadonlySet<string>,
    ): Field[] =>
      properties.flatMap(({ key, schema: property }) => {
        if (site.path.length === 0 && key === this.bindingKey) return [];
        if (property.rejectsAll) return [];
        const entry = byKey.get(key);
        const field = this.field({
          ...this.childSite(site, key),
          label: propertyLabel(key, property.title),
          schema: property,
          node: entry?.value ?? null,
          required: requiredKeys.has(key),
          lock: entry?.lock ?? site.lock,
        });
        return [schema?.excludesKey(key) ? { ...field, excludedKey: true } : field];
      });
    const children = declaredFields(declared, required);
    const declaredKeys = new Set(
      declared.filter(({ schema }) => !schema.rejectsAll).map(({ key }) => key),
    );
    const extraEntries: ExtraEntry[] = [];
    for (const entry of entries) {
      if (declaredKeys.has(entry.key)) continue;
      const path = [...site.path, entry.key];
      const property = schema?.schemaOfKey(entry.key) ?? null;
      if (property === null || property.rejectsAll) {
        extraEntries.push({
          id: printFieldPath(path),
          key: entry.key,
          text: this.textOf(entry.value),
        });
      } else {
        children.push(
          this.field({
            ...this.childSite(site, entry.key),
            label: entry.key,
            schema: property,
            node: entry.value,
            required: false,
            lock: entry.lock,
          }),
        );
      }
    }
    const alternativeChildren = alternativeFields(alternatives, (alternative, index) =>
      index === selected
        ? children
        : declaredFields(
            mergeProperties(schema?.properties() ?? [], alternative.properties()),
            new Set([...(schema?.required ?? []), ...alternative.required]),
          ),
    );
    return {
      ...this.base(site, mapping !== null || this.isUnfilledScalar(site.node)),
      kind,
      ...(schema?.compositionDeclaration
        ? { compositionDeclaration: schema.compositionDeclaration }
        : {}),
      children,
      extraEntries,
      alternatives: alternatives.map((alternative) => alternative.title),
      selectedAlternative: selected,
      alternativeChildren,
      entryTemplate: this.entryTemplate(site, kind),
      collapsed: schema?.collapsed ?? false,
    };
  }

  private targetContracts(schema: SchemaView): readonly string[] {
    const contracts = readContracts(schema.targetContracts);
    return contracts.ok ? contracts.entries : [];
  }

  /** Each path names a record address in the current form, relative to its root. */
  private targetScopes(raw: JsonValue, contracts: readonly string[]): ChoiceScope[] | null {
    if (!isJsonObject(raw) || !Object.keys(raw).length) return null;
    const scopes: ChoiceScope[] = [];
    for (const [contract, path] of Object.entries(raw)) {
      if (!contracts.includes(contract) || typeof path !== "string" || !path.trim()) return null;
      let field: YamlPath;
      try {
        field = parseFieldPath(path);
      } catch (error) {
        if (error instanceof FieldPathError) return null;
        throw error;
      }
      const address = readTarget(valueAtPath(this.rootValue, field));
      const target = address.ok ? address.target : undefined;
      const records = target?.id && !target.unit ? [target.id] : [];
      scopes.push({
        contracts: [contract],
        records,
        ...(target?.repository ? { repository: target.repository } : {}),
      });
    }
    return scopes;
  }

  private localTargets(paths: JsonValue | null): string[] {
    const counts = new Map<string, number>();
    if (!Array.isArray(paths)) return [];
    for (const value of paths) {
      if (typeof value !== "string") continue;
      let collection: YamlPath;
      try {
        collection = parseFieldPath(value);
      } catch (error) {
        if (error instanceof FieldPathError) continue;
        throw error;
      }
      const schema = collection.reduce<SchemaView | null>(
        (parent, segment) =>
          (typeof segment === "string"
            ? (parent?.properties().find(({ key }) => key === segment)?.schema ??
              parent?.schemaOfKey(segment))
            : parent?.items()) ?? null,
        this.rootSchema,
      );
      const itemIdentifier = schema?.items()?.declaredIdentifier;
      const singleIdentifier = schema?.declaredIdentifier;
      const identifiers =
        typeof itemIdentifier === "string"
          ? entryIdentifiers(this.rootValue, {
              schema: "",
              collection,
              key: itemIdentifier.split("."),
            })
          : typeof singleIdentifier === "string"
            ? this.singleUnitIdentifier(collection, singleIdentifier)
            : [];
      for (const id of identifiers) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return [...counts].filter(([, count]) => count === 1).map(([id]) => id);
  }

  private singleUnitIdentifier(collection: YamlPath, identifier: string): string[] {
    const value = valueAtPath(this.rootValue, [...collection, ...identifier.split(".")]);
    return typeof value === "string" && value !== "" ? [value] : [];
  }

  /** Site of the entry `key` of the mapping at `site`, before its schema and its node. */
  private childSite(
    site: FieldSite,
    key: string,
  ): Pick<FieldSite, "path" | "identity" | "templates"> {
    return {
      path: [...site.path, key],
      identity: [...site.identity, key],
      templates: site.templates,
    };
  }

  /** Absent entry of a mapping keyed by identifiers, placed under the key `""`. */
  private entryTemplate(site: FieldSite, kind: MappingKind): Field | null {
    if (kind !== "keyed-table" && kind !== "keyed-records") return null;
    const schema = site.schema?.dynamicSchema() ?? null;
    if (schema === null || site.templates >= MAX_TEMPLATE_DEPTH) return null;
    return this.field({
      path: [...site.path, ""],
      identity: [...site.identity, ""],
      templates: site.templates + 1,
      label: "",
      schema,
      node: null,
      required: false,
      lock: site.lock,
    });
  }

  private sequenceField(site: FieldSite, kind: SequenceKind): SequenceField {
    const sequence = site.node?.kind === "sequence" ? site.node : null;
    const itemSchema = site.schema?.items() ?? null;
    const nodes = sequence?.items ?? [];
    const identifiers = this.identities.of(printFieldPath(site.identity), nodes.length);
    const item = (index: number, node: YamlNode | null, identifier: string, templates: number) =>
      this.field({
        path: [...site.path, index],
        identity: [...site.identity, identifier],
        templates,
        label: `#${index + 1}`,
        schema: itemSchema,
        node,
        required: false,
        lock: site.lock,
      });
    const items = nodes.map((node, index) =>
      item(index, node, identifiers.items[index] ?? "", site.templates),
    );
    const next =
      site.templates < MAX_TEMPLATE_DEPTH
        ? item(nodes.length, null, identifiers.next, site.templates + 1)
        : null;
    return {
      ...this.base(site, sequence !== null || this.isUnfilledScalar(site.node)),
      kind,
      items,
      next,
      collapsed: site.schema?.collapsed ?? false,
    };
  }

  /**
   * Entries of the keyword `x-rules` of the field, over the subschemas that it composes; a value
   * other than a sequence is reported.
   */
  private rulesOf(site: FieldSite): readonly JsonValue[] {
    if (site.schema === null) return [];
    if (site.schema.malformedRules) {
      this.issues.push({
        path: printFieldPath(site.path),
        message: "The keyword `x-rules` must hold a sequence of rule declarations.",
      });
    }
    return site.schema.rules;
  }

  /** Whether `node` is absent or holds an unfilled scalar, which fits every kind. */
  private isUnfilledScalar(node: YamlNode | null): boolean {
    return node === null || (node.kind === "scalar" && this.unfilled.has(node.value));
  }

  /**
   * Whether `node` holds an unfilled value: an unfilled scalar, or an empty collection that the
   * schema declares unfilled, such as `[]`.
   */
  private isUnfilled(node: YamlNode | null): boolean {
    if (node?.kind === "sequence" && node.items.length === 0) return this.unfilled.has([]);
    if (node?.kind === "mapping" && node.entries.length === 0) return this.unfilled.has({});
    return this.isUnfilledScalar(node);
  }

  private textOf(node: YamlNode | null): string {
    return node?.range ? this.source.slice(node.range.start, node.range.end) : "";
  }
}

/**
 * A local label can abbreviate a reference with optional annotations. For a new entry, expose
 * the selector and annotations when the required reference admits the same local units.
 */
function draftBranch(branches: readonly SchemaView[]): SchemaView | undefined {
  const [first, second] = branches;
  if (
    branches.length !== 2 ||
    !first?.types.includes("string") ||
    !second?.types.includes("object")
  ) {
    return first;
  }
  if (second.required.size !== 1) return first;
  const reference = second.properties().find(({ key }) => second.required.has(key));
  const local = reference && targetReferenceBranches(reference.schema)?.local;
  return local && jsonEquals(first.declaredUnits, local.declaredUnits) ? second : first;
}

/** A control hint only. The validator checks the complete schema, including conditions. */
function declaresNull(schema: SchemaView, depth = 0): boolean {
  if (schema.enumValues !== null) return schema.enumValues.includes(null);
  if (schema.constValue !== null) return schema.constValue.value === null;
  if (schema.types.length > 0) return schema.types.includes("null");
  if (depth >= MAX_TEMPLATE_DEPTH) return false;
  return [...schema.oneOf(), ...schema.alternatives("anyOf")].some((branch) =>
    declaresNull(branch, depth + 1),
  );
}

/** Kind displaying a value that no schema describes, from the shape of the value. */
function kindOfNode(node: YamlNode | null): FieldKind {
  if (node?.kind === "mapping") return "group";
  if (node?.kind === "sequence") return "list";
  return "text";
}

/**
 * Position of the alternative that a mapping with `keys` matches: among the alternatives whose
 * required keys are all present, the one declaring the most present keys. Returns `null` when
 * no alternative has its required keys, or when the mapping is empty.
 */
function selectAlternative(
  alternatives: readonly SchemaView[],
  keys: ReadonlySet<string>,
): number | null {
  let best: number | null = null;
  let bestScore = 0;
  alternatives.forEach((alternative, index) => {
    if (![...alternative.required].every((key) => keys.has(key))) return;
    const score = alternative.properties().filter(({ key }) => keys.has(key)).length;
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return best;
}

function valueAtPath(value: JsonValue, path: YamlPath): JsonValue | undefined {
  return path.reduce<JsonValue | undefined>((current, segment) => {
    if (typeof segment === "number")
      return Array.isArray(current) ? (current as readonly JsonValue[])[segment] : undefined;
    return isJsonObject(current) && Object.prototype.hasOwnProperty.call(current, segment)
      ? current[segment]
      : undefined;
  }, value);
}
