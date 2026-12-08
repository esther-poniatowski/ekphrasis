/**
 * Exit criterion of the milestone *Validation*: a conditional rule, in which the purpose of
 * a trial decides the required fields, is expressed in a schema and reported correctly on the
 * fixtures.
 *
 * The expected fields follow the conditional rule that the trial schema of the fixtures
 * states, where `null`, `[]`, `{}` and `open` count as unfilled:
 *
 * | Purpose | Fields of the trial required |
 * | --- | --- |
 * | `prediction` | `task.required_precision.outputs_to_fit` |
 * | `explanation` | `subject.comparison.baseline_set`, `task.requested_link` |
 * | `limit-study` | `task.strength`, `task.proof_steps` |
 * | `description`, `exploration`, `model-study` | none |
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, FormService, type FormReady } from "../../src/application";
import { IssueIndex } from "../../src/domain";
import { FileSchemaLoader, YamlDocumentParser } from "../../src/infrastructure";
import { DirectoryFileSource, FIXTURE_BINDINGS, FIXTURE_RULES } from "../support/fixture-vault";
import { createValidation } from "../support/validation";
import { FIXTURES_ROOT, readYamlFiles } from "../support/yaml-files";

const forms = new FormService(
  new YamlDocumentParser(),
  new FileSchemaLoader(new DirectoryFileSource(FIXTURES_ROOT)),
  createValidation(),
  () => ({ ...DEFAULT_SETTINGS, pathRules: FIXTURE_RULES }),
);

const TRIAL = "research/trial.yml";
const files = new Map(readYamlFiles(FIXTURES_ROOT).map(({ name, text }) => [name, text]));
const trial = files.get(TRIAL) ?? "";

async function open(name: string, text: string): Promise<FormReady> {
  const state = await forms.open(name, text);
  if (state.status !== "form") throw new Error(`Expected a form, got ${state.status}.`);
  return state;
}

/** Text of the trial fixture with its purpose set to `purpose`. */
function withPurpose(purpose: string, text = trial): string {
  const changed = text.replace(/^ {2}purpose: explanation/m, `  purpose: ${purpose}`);
  if (changed === text && purpose !== "explanation")
    throw new Error("The purpose line was not found.");
  return changed;
}

/** Printed paths and checkers of the issues of a form. */
function issuesOf(state: FormReady): [string, string, boolean][] {
  return state.report.issues.map(({ id, checker, missing }) => [id, checker, missing]);
}

describe("conditional rule on the trial fixture", () => {
  it.each([
    ["description", []],
    ["exploration", []],
    ["prediction", []],
    ["explanation", [["task.requested_link", "required-when", true]]],
    ["limit-study", [["task.proof_steps", "required-when", true]]],
    ["model-study", []],
    ["open", [["task.purpose", "required", true]]],
  ] as const)(
    "with the purpose %s, reports the unfilled fields that the purpose requires",
    async (purpose, expected) => {
      const state = await open(TRIAL, withPurpose(purpose));
      expect(issuesOf(state)).toEqual(expected);
      expect(state.report.schemaIssues).toEqual([]);
    },
  );

  it("reports a required field inside an absent group at the field itself", async () => {
    const text = withPurpose("prediction").replace(
      / {2}required_precision:[\s\S]*?(?= {2}proof_steps)/,
      "",
    );
    const state = await open(TRIAL, text);
    expect(issuesOf(state)).toEqual([
      ["task.required_precision.outputs_to_fit", "required-when", true],
    ]);
    const index = IssueIndex.of(state.model, state.report.issues);
    expect(index.at("task.required_precision.outputs_to_fit")).toHaveLength(1);
    expect(index.countWithin(["task"])).toBe(1);
    expect(index.unplaced).toEqual([]);
  });

  it("reports every field that the purpose requires, and reports each once", async () => {
    const text = withPurpose("explanation")
      .replace(/ {4}baseline_set:[\s\S]*?(?= {4}compatibility)/, "")
      .replace("requested_link: open", "requested_link: rule");
    expect(issuesOf(await open(TRIAL, text))).toEqual([
      ["subject.comparison.baseline_set", "required-when", true],
    ]);
  });

  it("displays the issue of the fixture at its field and in the heading of its group", async () => {
    const state = await open(TRIAL, trial);
    const index = IssueIndex.of(state.model, state.report.issues);
    expect(index.at("task.requested_link").map(({ message }) => message)).toEqual([
      "This field is required when `task.purpose` equals `explanation`.",
    ]);
    expect([index.countWithin(["task"]), index.countWithin(["subject"])]).toEqual([1, 0]);
  });
});

describe("issues of the other bound fixtures", () => {
  it("merges the rejected alternatives of a placeholder into one issue", async () => {
    const name = "project/lexicon.yml";
    const state = await open(name, files.get(name) ?? "");
    expect(state.report.issues).toEqual([
      expect.objectContaining({
        id: "terms.natural-frequency.category",
        checker: "oneOf",
        message: "The value must be one of: `noun`, `verb`, `adjective`.",
      }),
    ]);
  });

  it.each(
    Object.keys(FIXTURE_BINDINGS).filter(
      (name) => !["research/trial.yml", "project/lexicon.yml"].includes(name),
    ),
  )("reports no issue on %s", async (name) => {
    const state = await open(name, files.get(name) ?? "");
    expect(state.report).toMatchObject({ issues: [], schemaIssues: [] });
  });
});
