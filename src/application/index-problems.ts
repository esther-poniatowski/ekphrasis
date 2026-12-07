/**
 * Problems of the index of records that the host reports to the user, and the notice that groups
 * them.
 *
 * Ekphrasis detects no defect of its own here. A problem is either a record that the index reads
 * without the schema that its binding names, since the binding of Ekphrasis refused it, or a
 * defect that the index of `@anagraphe/read` records, under the kind of the finding of Anagraphe
 * that reports the same defect.
 */
import { UNREADABLE_SCHEMA, type RegistryProblem } from "@anagraphe/read";

/** Kind of the problem of a record bound by its binding key whose schema declares another constant. */
export const CONTRACT_MISMATCH = "contract-mismatch";

/** Kind of the problem of a record whose binding does not resolve. */
export const INVALID_BINDING = "invalid-binding";

/** Kind of the finding of Anagraphe on a record registry that violates its contract. */
export const INVALID_RECORD_REGISTRY = "invalid-record-registry";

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

/** Group of each kind in the notice; a kind absent from the table forms a group of its own. */
const GROUPS: Readonly<Record<string, GroupLabel>> = {
  [CONTRACT_MISMATCH]: UNBOUND_RECORDS,
  [INVALID_BINDING]: UNBOUND_RECORDS,
  [UNREADABLE_SCHEMA]: UNBOUND_RECORDS,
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
    const files = [...new Set(members.map(({ path }) => path))];
    const named = files.slice(0, NAMED_FILES).map((path) => `\`${path}\``);
    const more = files.length > NAMED_FILES ? ` and ${files.length - NAMED_FILES} more` : "";
    const noun = members.length === 1 ? label.one : label.many;
    return `- ${members.length} ${noun}: ${named.join(", ")}${more}`;
  });
  return [
    `Ekphrasis: the index of records holds ${problems.length} new problems.`,
    ...lines,
    "The developer console lists every problem.",
  ].join("\n");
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

/** `text` without its final period or colon, so that a message closes it once. */
export function withoutFinalMark(text: string): string {
  return text.replace(/[.:]\s*$/u, "");
}

/** `text` opening on a capital letter, as a sentence opens. */
export function capitalized(text: string): string {
  return `${text[0]?.toUpperCase() ?? ""}${text.slice(1)}`;
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
