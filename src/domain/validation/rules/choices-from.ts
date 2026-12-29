/**
 * Project a referenced row onto a checklist. A source may supply labels directly or match
 * its values against a property of candidate rows. The schema chooses all paths.
 */
import { ANY_ITEM, readTarget } from "@anagraphe/read";
import type { YamlPath } from "../../model";
import { jsonEquals, type JsonValue } from "../../schema/json";
import { hasWildcard, InstanceData } from "../instance-data";
import { RuleArguments, type Checker, type RuleContext, type RulePath } from "./declaration";

interface Source {
  readonly fromCandidates: boolean;
  readonly key: RulePath;
  readonly values: RulePath;
  readonly match: YamlPath | null;
}

/** Read a single path from a row, or from the mapping containing the checklist. */
function relative(args: RuleArguments, name: string): YamlPath {
  const path = args.requiredPath(name);
  if (!path.text || hasWildcard(path.segments)) args.fail(`\`${name}\` must name one field`);
  return path.segments as YamlPath;
}

/** Bind the source paths once, rejecting incomplete or ambiguous declarations. */
function sourcesOf(args: RuleArguments): Source[] {
  const items = args.value("sources");
  if (!Array.isArray(items) || !items.length) return args.fail("it requires a list of sources");
  return items.map((item: JsonValue) => {
    const source = new RuleArguments(args.check, { item }).mapping("item");
    const key = source.requiredPath("key");
    const values = source.requiredPath("values");
    const match = source.value("match") === undefined ? null : relative(source, "match");
    if (!key.text || !values.text) source.fail("its source must name a key and values");
    const from = source.string("from");
    if (from !== null && from !== "candidates") source.fail("unknown source record");
    source.finish();
    return { key, values, match, fromCandidates: from === "candidates" };
  });
}

/** Each link is a record reference in the preceding record, starting at the open form. */
function linksOf(args: RuleArguments) {
  const raw = args.value("linked");
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || !raw.length) return args.fail("linked requires a nonempty list");
  return raw.map((item: JsonValue) => {
    const link = new RuleArguments(args.check, { item }).mapping("item");
    const path = relative(link, "path");
    const contract = link.string("contract") || link.fail("a link requires a contract");
    link.finish();
    return { path, contract };
  });
}

function resolveRecords(
  context: RuleContext,
  links: ReturnType<typeof linksOf>,
  reference: YamlPath,
) {
  const selected = context.data.at([...context.base.slice(0, -1), ...reference]);
  if (!links.length) {
    return typeof selected === "string"
      ? { selected, record: undefined, source: context.data, candidates: context.data }
      : null;
  }
  const endpoint = readTarget(selected);
  if (!endpoint.ok || !endpoint.target.unit) return null;
  let candidates = context.data;
  let source: InstanceData | null = null;
  for (const { path, contract } of links) {
    const link = readTarget(candidates.at(path));
    if (!link.ok || !link.target.id || link.target.unit) return null;
    if (
      !source &&
      (link.target.id !== endpoint.target.id ||
        !context.environment.linkedRecord?.(endpoint.target, contract))
    )
      return null;
    const value = context.environment.linkedRecord?.(link.target, contract);
    if (!value) return null;
    candidates = new InstanceData(value, context.data.unfilled);
    source ??= candidates;
  }
  return {
    selected: endpoint.target.unit,
    record: endpoint.target.id,
    source: source ?? candidates,
    candidates,
  };
}

/** Bind the enclosing item indices before expanding any nested rows. */
function enclosingPath(base: YamlPath, path: RulePath): YamlPath | null {
  const address: (string | number)[] = [];
  for (const [index, segment] of path.segments.entries()) {
    const bound = base[index];
    if (segment === ANY_ITEM && typeof bound === "number") {
      address.push(bound);
    } else if (typeof segment === "string" || typeof segment === "number") {
      address.push(segment);
    } else return null;
  }
  return address;
}

type CandidateFilter = (path: YamlPath, label: string, match: YamlPath) => boolean;
type SourceChoices = (context: RuleContext, reference: YamlPath) => ReadonlySet<string>;

/** Project a list of labels, or the union of lists in matching rows of the enclosing record. */
function poolOf(
  args: RuleArguments,
  candidates: RulePath,
  sourceChoices: SourceChoices,
): (context: RuleContext, records: InstanceData) => CandidateFilter {
  const raw = args.value("within");
  if (raw === undefined) return () => () => true;
  if (typeof raw === "string") {
    const path = args.requiredPath("within");
    return ({ data, base }) => {
      const address = enclosingPath(base, path);
      if (!address) return () => false;
      const value = data.at(address);
      if (value === undefined) return () => true;
      const labels = new Set(Array.isArray(value) ? value : []);
      return (_, label) => labels.has(label);
    };
  }
  const pool = args.mapping("within");
  const rows = pool.requiredPath("rows");
  const when = pool.mapping("when");
  const key = relative(when, "field");
  const expected = when.value("equals");
  if (expected === undefined) when.fail("it requires an equality value");
  when.finish();
  const values = relative(pool, "values");
  const reference = pool.value("reference") === undefined ? null : relative(pool, "reference");
  const fallback = relative(pool, "otherwise_without");
  pool.finish();
  const last = rows.segments.length - 1;
  if (rows.segments[last] !== ANY_ITEM) pool.fail("the row path must end in an item wildcard");
  const parent = { text: rows.text, segments: rows.segments.slice(0, last) };
  return ({ data, base, environment }, records) => {
    const address = enclosingPath(base, parent);
    if (!address) return () => false;
    const sequence = data.at(address);
    const labels = new Set<JsonValue>();
    let matched = false;
    if (Array.isArray(sequence)) {
      for (let index = 0; index < sequence.length; index++) {
        const row = [...address, index];
        if (!jsonEquals(data.at([...row, ...key]), expected)) continue;
        matched = true;
        const path = [...row, ...values];
        const list = data.at(path);
        if (!Array.isArray(list)) continue;
        const admitted = reference
          ? sourceChoices({ data, base: path, environment }, reference)
          : null;
        for (const label of list as readonly JsonValue[]) {
          if (typeof label === "string" && (!admitted || admitted.has(label))) labels.add(label);
        }
      }
    }
    return (path, label, match) => {
      if (labels.has(label)) return true;
      if (records.isFilled([...path.slice(0, -1), ...fallback])) return false;
      if (!matched) return true;
      const property = records.at([...path.slice(0, -1), ...match]);
      return !records
        .expand([], candidates.segments)
        .some(
          (other) =>
            labels.has(records.at(other) ?? null) &&
            jsonEquals(records.at([...other.slice(0, -1), ...match]), property),
        );
    };
  };
}

/** Resolve one row by key, refusing duplicate identifiers. */
function selectedValues(
  data: InstanceData,
  source: Source,
  selected: string,
  record?: string,
): Set<string> {
  const rows = data.expand([], source.key.segments).filter((path) => {
    const key = data.at(path);
    if (typeof key === "string") return key === selected;
    if (!record) return false;
    const target = readTarget(key);
    return target.ok && target.target.id === record && target.target.unit === selected;
  });
  const row = rows[0];
  const values = new Set<string>();
  if (rows.length !== 1 || !row) return values;
  for (const path of data.expand(row.slice(0, -1), source.values.segments)) {
    const value = data.at(path);
    if (typeof value === "string") values.add(value);
  }
  return values;
}

/** Keep the enclosing selection local even when the source and candidates are linked. */
export const choicesFrom: Checker = {
  name: "choices-from",
  bind(args) {
    const reference = relative(args, "reference");
    const candidates = args.requiredPath("candidates");
    const sources = sourcesOf(args);
    const links = linksOf(args);
    const project = (
      context: RuleContext,
      key: YamlPath,
      constrain: boolean,
    ): ReadonlySet<string> => {
      const resolved = resolveRecords(context, links, key);
      const allowed = new Set<string>();
      if (!resolved) return allowed;
      const { selected, candidates: data } = resolved;
      const accepts = constrain ? pool(context, data) : () => true;
      const paths = data.expand([], candidates.segments);
      const labels = new Set(paths.map((path) => data.at(path)));
      for (const source of sources) {
        const values = selectedValues(
          source.fromCandidates ? data : resolved.source,
          source,
          selected,
          resolved.record,
        );
        if (!source.match) {
          for (const label of values) {
            if (labels.has(label)) allowed.add(label);
          }
          continue;
        }
        for (const path of paths) {
          const label = data.at(path);
          const key = data.at([...path.slice(0, -1), ...source.match]);
          if (typeof label !== "string" || typeof key !== "string") continue;
          if (values.has(key) && accepts(path, label, source.match)) allowed.add(label);
        }
      }
      return allowed;
    };
    const pool = poolOf(args, candidates, (context, key) => project(context, key, false));
    if (!candidates.text) args.fail("its candidates must name a field");
    args.finish();
    const choices = (context: RuleContext) => project(context, reference, true);
    return Object.assign(() => [], { choices });
  },
};
