import { describe, expect, it } from "vitest";
import { UNKNOWN_UNIT_REFERENCE, UNREADABLE_SCHEMA } from "@anagraphe/read";
import {
  CONTRACT_MISMATCH,
  DUPLICATE_IDENTIFIER,
  IndexFailures,
  INVALID_BINDING,
  INVALID_IDENTIFIER,
  INVALID_RECORD_REGISTRY,
  MISSING_IDENTIFIER,
  problemsNotice,
  UNREADABLE_RECORD,
  type IndexProblem,
} from "../../src/application";

/** Problem of the kind `kind` in the file at `path`. */
function problem(kind: string, path: string, pointer = ""): IndexProblem {
  return { kind, path, schema: null, pointer, message: `The file \`${path}\` fails.` };
}

describe("problemsNotice", () => {
  it("states no notice without a problem, and one problem whole", () => {
    expect(problemsNotice([])).toBeNull();
    expect(problemsNotice([problem(INVALID_BINDING, "a.yml")])).toBe(
      "Ekphrasis: The file `a.yml` fails.",
    );
  });

  it("groups several problems by kind, with a count and the first files of each group", () => {
    const problems = [
      problem(CONTRACT_MISMATCH, "a.yml"),
      problem(INVALID_BINDING, "b.yml"),
      problem(UNREADABLE_SCHEMA, "c.yml"),
      problem(INVALID_BINDING, "d.yml"),
      problem(INVALID_BINDING, "e.yml"),
      problem(INVALID_RECORD_REGISTRY, ".record-registry.yml"),
    ];
    expect(problemsNotice(problems)).toBe(
      [
        "Ekphrasis: the index of records holds 6 new problems.",
        "- 5 records read without the schema that their binding names: `a.yml`, `b.yml`, " +
          "`c.yml` and 2 more",
        "- 1 invalid record registry: `.record-registry.yml`",
        "The developer console lists every problem.",
      ].join("\n"),
    );
  });

  it("groups the defects of identifiers, the values naming no unit, the unread records and the duplicates", () => {
    const problems = [
      problem(MISSING_IDENTIFIER, "a.yml", "/id"),
      problem(INVALID_IDENTIFIER, "b.md", "/id"),
      problem(UNKNOWN_UNIT_REFERENCE, "c.yml", "/start"),
      problem(UNREADABLE_RECORD, "d.yml"),
      problem(DUPLICATE_IDENTIFIER, "e.yml", "/id"),
    ];
    expect(problemsNotice(problems)).toBe(
      [
        "Ekphrasis: the index of records holds 5 new problems.",
        "- 2 identifier defects of records: `a.yml`, `b.md`",
        "- 1 value naming no unit of its record: `c.yml`",
        "- 1 record that cannot be read: `d.yml`",
        "- 1 record holding an identifier that another record holds: `e.yml`",
        "The developer console lists every problem.",
      ].join("\n"),
    );
  });

  it("names each file of a group once, and a kind without a label by its name", () => {
    const problems = [problem("other-kind", "a.yml", "/x"), problem("other-kind", "a.yml", "/y")];
    expect(problemsNotice(problems)).toBe(
      [
        "Ekphrasis: the index of records holds 2 new problems.",
        "- 2 other-kind: `a.yml`",
        "The developer console lists every problem.",
      ].join("\n"),
    );
  });
});

describe("IndexFailures", () => {
  it("states each kind of failure once while it lasts, and again after an update completes", () => {
    const failures = new IndexFailures();
    const notice =
      "Ekphrasis: the index of records could not update, since TypeError: x is undefined. " +
      "Links by identifier and the problems of the index may be stale until it updates. The " +
      "developer console holds the error.";
    expect(failures.failed(new TypeError("x is undefined"))).toBe(notice);
    expect(failures.failed(new TypeError("x is undefined"))).toBeNull();
    expect(failures.failed(new Error("disk full."))).toContain("since Error: disk full.");
    expect(failures.failed(new TypeError("x is undefined"))).toBeNull();

    failures.completed();
    expect(failures.failed(new TypeError("x is undefined"))).toBe(notice);
  });
});
