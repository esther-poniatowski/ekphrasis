/**
 * Problems of the index of records that the host reports to the user, and the notice that groups
 * them.
 *
 * Ekphrasis detects no defect of its own here. A problem is either a record that the index reads
 * without the schema that its binding names, since the binding of Ekphrasis refused it, or a
 * defect that the index of `@anagraphe/read` records, under the kind of the finding of Anagraphe
 * that reports the same defect.
 */
import {
  IDENTIFIER_KEY,
  INVALID_IDENTIFIER_DECLARATION,
  INVALID_TARGET_CONTRACT,
  INVALID_UNITS_DECLARATION,
  UNKNOWN_UNIT_REFERENCE,
  UNREADABLE_SCHEMA,
  UNRESOLVED_REFERENCE,
  type RecordReading,
  type RegistryProblem,
  type SchemaProblem,
} from "@anagraphe/read";

/** Kind of the problem of a record bound by its binding key whose schema declares another constant. */
export const CONTRACT_MISMATCH = "contract-mismatch";

/** Kind of the problem of a record whose binding does not resolve. */
export const INVALID_BINDING = "invalid-binding";

/** Kind of the finding of Anagraphe on a record registry that violates its contract. */
export const INVALID_RECORD_REGISTRY = "invalid-record-registry";

/** Kind of the finding of Anagraphe on a record that leaves empty the identifier its schema declares. */
export const MISSING_IDENTIFIER = "missing-identifier";

/**
 * Kind of the finding of Anagraphe on an identifier outside the pattern `record-id`, on a unit
 * identifier outside the pattern `unit-id`, and on a later key path holding another identifier.
 */
export const INVALID_IDENTIFIER = "invalid-identifier";

/** Kind of the finding of Anagraphe on an identifier that several records of the vault hold. */
export const DUPLICATE_IDENTIFIER = "duplicate-identifier";

/** Kind of the finding of Anagraphe on a record whose document or frontmatter cannot be parsed. */
export const UNREADABLE_RECORD = "unreadable-record";

/** A problem of the index, reported once while it lasts. */
export interface IndexProblem {
  /** Kind of the problem, as Anagraphe names the finding when it reports the same defect. */
  readonly kind: string;
  /** Vault path of the file that the problem concerns: a record, a schema or the record registry. */
  readonly path: string;
  /** Vault path of the schema that the problem involves, if any. */
  readonly schema: string | null;
  /** JSON Pointer of the defect in its file; empty for the whole file. */
  readonly pointer: string;
  /** Message naming the file and the defect, with the reason. */
  readonly message: string;
}

/** Labels of a group of problems in the notice, for one problem and for several. */
interface GroupLabel {
  readonly one: string;
  readonly many: string;
}

const UNBOUND_RECORDS: GroupLabel = {
  one: "record read without the schema that its binding names",
  many: "records read without the schema that their binding names",
};

const IDENTIFIER_DEFECTS: GroupLabel = {
  one: "identifier defect of a record",
  many: "identifier defects of records",
};

const SCHEMA_DEFECTS: GroupLabel = { one: "defect of a schema", many: "defects of schemas" };

/** Group of each kind in the notice; a kind absent from the table forms a group of its own. */
const GROUPS: Readonly<Record<string, GroupLabel>> = {
  [CONTRACT_MISMATCH]: UNBOUND_RECORDS,
  [INVALID_BINDING]: UNBOUND_RECORDS,
  [UNREADABLE_SCHEMA]: UNBOUND_RECORDS,
  [MISSING_IDENTIFIER]: IDENTIFIER_DEFECTS,
  [INVALID_IDENTIFIER]: IDENTIFIER_DEFECTS,
  [UNKNOWN_UNIT_REFERENCE]: {
    one: "value naming no unit of its record",
    many: "values naming no unit of their record",
  },
  [UNRESOLVED_REFERENCE]: SCHEMA_DEFECTS,
  [INVALID_IDENTIFIER_DECLARATION]: SCHEMA_DEFECTS,
  [INVALID_TARGET_CONTRACT]: SCHEMA_DEFECTS,
  [INVALID_UNITS_DECLARATION]: SCHEMA_DEFECTS,
  [DUPLICATE_IDENTIFIER]: {
    one: "record holding an identifier that another record holds",
    many: "records holding an identifier that another record holds",
  },
  [UNREADABLE_RECORD]: {
    one: "record that cannot be read",
    many: "records that cannot be read",
  },
  [INVALID_RECORD_REGISTRY]: {
    one: "invalid record registry",
    many: "invalid record registries",
  },
};

/** Number of files that the notice names in each group. */
const NAMED_FILES = 3;

/**
 * Text of the notice of the new problems `problems`, or `null` when there is none. One problem is
 * stated whole. Several problems are grouped by kind, each group with its count and its first
 * files, and the developer console lists every problem.
 */
export function problemsNotice(problems: readonly IndexProblem[]): string | null {
  const [first] = problems;
  if (first === undefined) return null;
  if (problems.length === 1) return `Ekphrasis: ${first.message}`;
  const groups = new Map<string, { label: GroupLabel; members: IndexProblem[] }>();
  for (const problem of problems) {
    const label = GROUPS[problem.kind] ?? { one: problem.kind, many: problem.kind };
    const group = groups.get(label.many) ?? { label, members: [] };
    groups.set(label.many, { label, members: [...group.members, problem] });
  }
  const lines = [...groups.values()].map(({ label, members }) => {
    const noun = members.length === 1 ? label.one : label.many;
    return `- ${members.length} ${noun}: ${listed(members.map(({ path }) => path))}`;
  });
  return [
    `Ekphrasis: the index of records holds ${problems.length} new problems.`,
    ...lines,
    "The developer console lists every problem.",
  ].join("\n");
}

/** The first files of `paths`, each once and separated by commas, then the count of the others. */
function listed(paths: readonly string[]): string {
  const files = [...new Set(paths)];
  const named = files
    .slice(0, NAMED_FILES)
    .map((path) => `\`${path}\``)
    .join(", ");
  return files.length > NAMED_FILES ? `${named} and ${files.length - NAMED_FILES} more` : named;
}

/** The problems `problems`, sorted by the path of their file, then by their pointer. */
export function byPath(problems: IndexProblem[]): IndexProblem[] {
  return problems.sort(
    (a, b) => compare(a.path, b.path) || compare(a.kind, b.kind) || compare(a.pointer, b.pointer),
  );
}

/** Identity of a problem across answers: its kind, its file, its schema and its pointer. */
export function problemKey(problem: IndexProblem): string {
  return JSON.stringify([problem.kind, problem.path, problem.schema, problem.pointer]);
}

/** Why the index follows no retired identifier of the record registry at `path`. */
export function registryCause(path: string): string {
  return `the record registry \`${path}\` is invalid, so the index follows no retired identifier`;
}

/**
 * Each defect of a record registry in `problems`, as the read package states it, at its JSON
 * Pointer when the defect concerns a part of the registry.
 */
export function registryDefects(problems: readonly RegistryProblem[]): string[] {
  return problems.map(({ pointer, detail }) => {
    const reason = withoutFinalMark(detail);
    return pointer === "" ? reason : `at \`${pointer}\`, ${reason}`;
  });
}

/** Problem of the record registry at `path`, whose reading holds the defects `problems`. */
export function registryProblem(path: string, problems: readonly RegistryProblem[]): IndexProblem {
  const cause = registryCause(path);
  return {
    kind: INVALID_RECORD_REGISTRY,
    path,
    schema: null,
    pointer: "",
    message: `${capitalized(cause)}: ${registryDefects(problems).join("; ")}.`,
  };
}

/**
 * Problems of `record` that the index records, under the kinds of the findings of Anagraphe: a
 * document or a frontmatter that cannot be parsed, which leaves the record unread, then the
 * problems of its identifiers and its units: an identifier declared by the schema and left empty, an identifier
 * outside the pattern `record-id`, a later key path holding another identifier, a unit identifier
 * outside the pattern `unit-id`, and a value of a field declaring `x-units` that names no unit. A
 * record whose schema declares no identifier, and whose default key holds none, has no problem.
 */
export function recordProblems(record: RecordReading): IndexProblem[] {
  const { path, identifier } = record;
  const problem = (kind: string, pointer: string, message: string): IndexProblem => ({
    kind,
    path,
    schema: null,
    pointer,
    message,
  });
  const unreachable = "so no link by identifier reaches it";
  if (record.problem !== null) {
    const reason = withoutFinalMark(record.problem);
    const message = `The index cannot read the record \`${path}\`, since ${reason}, ${unreachable}.`;
    return [problem(UNREADABLE_RECORD, "", message)];
  }
  const problems: IndexProblem[] = [];
  if (identifier.status === "missing") {
    const declarer =
      record.contract === null ? "its schema" : `its contract \`${record.contract}\``;
    problems.push(
      problem(
        MISSING_IDENTIFIER,
        identifier.pointer,
        `The record \`${path}\` leaves empty its identifier at \`${identifier.pointer}\`, which ${declarer} declares, ${unreachable}.`,
      ),
    );
  }
  if (identifier.status === "invalid") {
    problems.push(
      problem(
        INVALID_IDENTIFIER,
        identifier.pointer,
        `The identifier ${shown(identifier.value)} of the record \`${path}\`, at \`${identifier.pointer}\`, lies outside the pattern of record-id, ${unreachable}.`,
      ),
    );
  }
  for (const { pointer, value } of record.conflicts) {
    const held =
      identifier.status === "valid" || identifier.status === "invalid"
        ? `the identifier ${shown(identifier.value)}`
        : "no identifier";
    problems.push(
      problem(
        INVALID_IDENTIFIER,
        pointer,
        `The record \`${path}\` holds the identifier ${shown(value)} at \`${pointer}\`, and ${held} at \`${identifier.pointer}\`, its first key path holding \`${IDENTIFIER_KEY}\`.`,
      ),
    );
  }
  for (const { pointer, value } of record.invalidUnits) {
    problems.push(
      problem(
        INVALID_IDENTIFIER,
        pointer,
        `The unit identifier ${shown(value)} of the record \`${path}\`, at \`${pointer}\`, lies outside the pattern of unit-id.`,
      ),
    );
  }
  for (const { pointer, value } of record.unknownUnitReferences) {
    problems.push(
      problem(
        UNKNOWN_UNIT_REFERENCE,
        pointer,
        `The value ${shown(value)} of the record \`${path}\`, at \`${pointer}\`, names no unit that its field admits.`,
      ),
    );
  }
  return problems;
}

/**
 * Problem of the schema defect `problem`, other than an unreadable schema, which the index records
 * under the kind of the finding of Anagraphe. `followers` are the records whose schema is the
 * document of the defect or refers to it.
 */
export function schemaProblem(problem: SchemaProblem, followers: readonly string[]): IndexProblem {
  const { kind, document, pointer, detail } = problem;
  const at = pointer === "" ? "" : ` at \`${pointer}\``;
  const follow =
    followers.length === 0
      ? "No record of the vault follows it."
      : followers.length === 1
        ? `The record ${listed(followers)} follows it.`
        : `The records ${listed(followers)} follow it.`;
  return {
    kind,
    path: document,
    schema: document,
    pointer,
    message: `The schema \`${document}\` holds a defect${at}: ${withoutFinalMark(detail)}. ${follow}`,
  };
}

/**
 * Problem of `record` when its valid identifier is also held by other records, among `holders`,
 * the paths of every record holding it as the index records them; `null` otherwise.
 */
export function duplicateProblem(
  record: RecordReading,
  holders: readonly string[],
): IndexProblem | null {
  const { path, identifier } = record;
  const others = holders.filter((holder) => holder !== path);
  if (identifier.status !== "valid" || others.length === 0) return null;
  return {
    kind: DUPLICATE_IDENTIFIER,
    path,
    schema: null,
    pointer: identifier.pointer,
    message:
      `The identifier ${shown(identifier.value)} of the record \`${path}\`, at ` +
      `\`${identifier.pointer}\`, is also held by ${listed(others)}, so a link by identifier ` +
      "opens none of these records.",
  };
}

/** `value` as a message shows it: a string as written, any other value as JSON. */
function shown(value: unknown): string {
  return `\`${typeof value === "string" ? value : JSON.stringify(value)}\``;
}

/** `text` without its final period or colon, so that a message closes it once. */
export function withoutFinalMark(text: string): string {
  return text.replace(/[.:]\s*$/u, "");
}

/** `text` opening on a capital letter, as a sentence opens. */
export function capitalized(text: string): string {
  return `${text[0]?.toUpperCase() ?? ""}${text.slice(1)}`;
}

/**
 * Failures of the updates of the index, so that the host reports each kind of failure once while
 * it lasts. The kind of a failure is the name and the message of its error. A failure lasts until
 * an update of the index completes.
 */
export class IndexFailures {
  private readonly reported = new Set<string>();

  /** Text of the notice of the failure `error`, or `null` when its kind was reported already. */
  failed(error: unknown): string | null {
    const kind = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    if (this.reported.has(kind)) return null;
    this.reported.add(kind);
    return (
      `Ekphrasis: the index of records could not update, since ${withoutFinalMark(kind)}. ` +
      "Links by identifier and the problems of the index may be stale until it updates. The " +
      "developer console holds the error."
    );
  }

  /** Records an update of the index that completed, which ends every failure. */
  completed(): void {
    this.reported.clear();
  }
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
