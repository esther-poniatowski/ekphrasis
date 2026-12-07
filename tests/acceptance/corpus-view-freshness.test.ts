/**
 * Optional integration test of generated-view freshness against the command of a consumer, with
 * the values that the consumer supplies (`tests/support/consumer.ts`): its corpus, its
 * configuration of Ekphrasis, whose source-state checkers name the command that computes the
 * state of the source records, and the interpreter of that command. Two more variables name the
 * views that the consumer generated outside the corpus, `EKPHRASIS_VIEWS`, and the folder of their
 * source records, `EKPHRASIS_VIEW_SOURCE`, which replaces the working directory of each
 * source-state checker, since the views lie outside the corpus. Ekphrasis copies no logic of the
 * consumer.
 */
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  CustomCheckerService,
  SOURCE_STATE_CHECKER,
  type CustomCheckerRegistration,
} from "../../src/application";
import { PythonCheckerProcess } from "../../src/infrastructure";
import {
  CONFIGURATION_VARIABLE,
  checkerPython,
  consumerSettings,
  consumerVault,
  corpusRoot,
  selects,
} from "../support/consumer";
import { readYamlFiles } from "../support/yaml-files";

const VIEWS_VARIABLE = "EKPHRASIS_VIEWS";
const VIEW_SOURCE_VARIABLE = "EKPHRASIS_VIEW_SOURCE";
const views = process.env[VIEWS_VARIABLE];
const source = process.env[VIEW_SOURCE_VARIABLE];
const settings = corpusRoot === null ? null : consumerSettings();

/** Source-state checkers of the configuration, run from the folder of the source records. */
const registrations: readonly CustomCheckerRegistration[] = (settings?.customCheckers ?? [])
  .filter(
    ({ module, function: name }) =>
      module === SOURCE_STATE_CHECKER.module && name === SOURCE_STATE_CHECKER.function,
  )
  .map((registration) => ({
    ...registration,
    arguments: { ...registration.arguments, root: source ?? "" },
  }));
const enabled =
  corpusRoot !== null &&
  settings !== null &&
  checkerPython !== null &&
  views !== undefined &&
  source !== undefined &&
  registrations.length > 0;
const runner = enabled
  ? new PythonCheckerProcess(checkerPython ?? "", registrations, 120_000)
  : null;

afterAll(async () => runner?.close());

/** Contract that the binding key of `text` names, or `null` when it names none. */
function referenceOf(text: string): string | null {
  try {
    const value = (parse(text) as Record<string, unknown> | null)?.[settings?.bindingKey ?? ""];
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

describe.skipIf(!enabled)(
  `current views under ${VIEWS_VARIABLE}, by ${CONFIGURATION_VARIABLE}`,
  () => {
    const checkers = new CustomCheckerService(
      () => registrations,
      () => runner,
      (path) => join(views ?? "", path),
    );
    const forms =
      settings === null || corpusRoot === null
        ? null
        : consumerVault(corpusRoot, settings).forms(checkers);
    // A skipped suite is still collected, so the files are read only when the views are named.
    const generated = (enabled ? readYamlFiles(views ?? "") : []).filter(({ text }) => {
      const reference = referenceOf(text);
      return reference !== null && registrations.some((item) => selects(item, reference));
    });

    it("checks at least one generated view", () => {
      expect(generated.length).toBeGreaterThan(0);
    });

    it.each(generated)("identifies $name as current", async ({ name, text }) => {
      if (forms === null) return;
      const state = await forms.open(name, text);
      expect(state.status).toBe("form");
      if (state.status !== "form") return;
      expect(state.report.issues).toEqual([]);
      expect(state.report.contexts).toContainEqual(
        expect.objectContaining({ label: "Source state", value: "current" }),
      );
    });
  },
);
