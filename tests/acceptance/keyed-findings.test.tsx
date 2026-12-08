// @vitest-environment happy-dom
/**
 * A finding of a findings log whose locus names an entry of a list by a keyed token opens the form
 * at that entry. The log of the fixtures conforms to the findings profile of Elenchos; the runner
 * reads it through the built-in function `findings_log`, as a user configures a tool that writes
 * such a log, and the form places the finding at the entry that holds the key, which is not the
 * first entry of the list.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanup, fireEvent } from "@testing-library/preact";
import { violations } from "@elenchos/profile";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { CustomCheckerService, FINDINGS_LOG_CHECKER } from "../../src/application";
import { PythonCheckerProcess } from "../../src/infrastructure";
import { MemoryFileSource } from "../support/fixture-vault";
import { element, renderForm } from "../support/rendered-form";
import { FIXTURES_ROOT } from "../support/yaml-files";

const LOG = join(FIXTURES_ROOT, "findings", "keyed-entry.sarif.json");
const root = mkdtempSync(join(tmpdir(), "ekphrasis-keyed-"));
const printer = join(root, "print-log.py");
writeFileSync(
  printer,
  "import sys\nsys.stdout.write(open(sys.argv[1], encoding='utf-8').read())\n",
);

const SCHEMA = [
  "type: object",
  "properties:",
  "  title: {type: string}",
  "  relations:",
  "    type: array",
  "    items:",
  "      type: object",
  "      properties:",
  "        key: {type: string}",
  "        expression: {type: string}",
  "",
].join("\n");

/** Record of the log: the entry keyed by `key: g` is the second entry of `relations`. */
const TEXT = [
  "title: Relaxation",
  "relations:",
  "  - key: f",
  "    expression: x = y",
  "  - key: g",
  "    expression: u = zz",
  "",
].join("\n");

const interpreter = process.env["PYTHON"] ?? "python3";
const registration = {
  name: "tool",
  ...FINDINGS_LOG_CHECKER,
  schemas: ["record.schema.yml"],
  arguments: { command: [printer, LOG] },
};

afterEach(cleanup);
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("finding of a findings log at a keyed entry", () => {
  it("reads a log that conforms to the findings profile", () => {
    expect(violations(JSON.parse(readFileSync(LOG, "utf8")))).toEqual([]);
  });

  it("opens the form at the entry that the keyed token names", async () => {
    const runner = new PythonCheckerProcess(interpreter, [registration], 10_000);
    const checkers = new CustomCheckerService(
      () => [registration],
      () => runner,
      (path) => join(root, path),
    );
    let form;
    try {
      form = await renderForm(
        new MemoryFileSource({ "record.schema.yml": SCHEMA }),
        [{ pattern: "record.yml", schema: "record.schema.yml" }],
        "record.yml",
        TEXT,
        true,
        {},
        checkers,
      );
    } finally {
      await runner.close();
    }

    const issue = element(
      form.container,
      '[data-path="relations[1].expression"] .ekphrasis-issue[data-checker="tool"]',
    );
    expect(issue.textContent).toContain("The expression names the undeclared identifier zz.");
    expect(element(issue, ".ekphrasis-issue-rule").textContent).toBe("relations/unresolved");
    expect(element(issue, ".ekphrasis-tool-property").textContent).toBe("tool/class: conformance");
    expect(
      form.container.querySelector('[data-path="relations[0].expression"] .ekphrasis-issue'),
    ).toBe(null);

    const links = Array.from(
      form.container.querySelectorAll<HTMLElement>(
        ".ekphrasis-issue-summary .ekphrasis-field-link",
      ),
    );
    const link = links.find((button) => button.textContent?.endsWith("expression") === true);
    expect(link).toBeDefined();
    fireEvent.click(link as HTMLElement);
    expect(form.reveals).toEqual([["relations", 1, "expression"]]);
  });
});
