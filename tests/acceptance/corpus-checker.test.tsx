// @vitest-environment happy-dom
/**
 * Optional corpus test of the instance checkers of a consumer, run through the generic
 * custom-checker interface on the records of the consumer, with the values that the consumer
 * supplies (`tests/support/consumer.ts`): its corpus, its configuration of Ekphrasis, whose
 * registrations hold the commands of its checkers, and the interpreter of those checkers. The
 * corpus is read and never modified, and the checkers run as the plugin runs them.
 *
 * For each instance checker of the configuration, the first record of the corpus that it checks
 * opens as a form. The form must display one issue per issue that the checker returns for the
 * record, and each context that it returns. Each finding whose locus names a node of the record,
 * as the findings profile of Elenchos resolves it, displays at the control of that node with its
 * rule and its properties, and a click on the field named by the summary focuses that control.
 */
import { join } from "node:path";
import { cleanup, fireEvent } from "@testing-library/preact";
import { resolveLocus, splitLocationName } from "@elenchos/profile";
import { parse } from "yaml";
import { afterEach, describe, expect, it } from "vitest";
import {
  CustomCheckerService,
  resolveCustomCheckerModules,
  type CustomCheckerItem,
  type CustomCheckerRegistration,
  type LocatedCheckerIssue,
} from "../../src/application";
import { planReveal, revealElement } from "../../src/adapters/obsidian/ui/reveal";
import { printFieldPath } from "@anagraphe/read";
import { fieldTrail, type JsonValue, type YamlPath } from "../../src/domain";
import { PythonCheckerProcess } from "../../src/infrastructure";
import {
  CHECKER_PYTHON_VARIABLE,
  CONFIGURATION_VARIABLE,
  CORPUS_VARIABLE,
  boundRecords,
  checkerPython,
  consumerSettings,
  corpusRoot,
  selects,
} from "../support/consumer";
import { DirectoryFileSource } from "../support/fixture-vault";
import { element, renderForm } from "../support/rendered-form";

/** A check of one record by a consumer may take several seconds. */
const TIMEOUT_MS = 120_000;

const settings = corpusRoot === null ? null : consumerSettings();
const instanceCheckers = (settings?.customCheckers ?? []).filter(
  (registration) => (registration.schemas ?? []).length > 0,
);
const ready = corpusRoot !== null && settings !== null && checkerPython !== null;

afterEach(cleanup);

/** Field path of the node that the location of `item` names in `instance`, when it names one. */
function namedNode(item: LocatedCheckerIssue, instance: JsonValue): YamlPath | null {
  if (item.location === undefined) return null;
  const resolution = resolveLocus(instance, splitLocationName(item.location).locus);
  return resolution === null || resolution.unresolved.length > 0 ? null : resolution.path;
}

function isLocated(item: CustomCheckerItem): item is LocatedCheckerIssue {
  return typeof item !== "string" && !("kind" in item && item.kind === "context");
}

describe.skipIf(!ready)(
  `instance checkers of ${CONFIGURATION_VARIABLE} on ${CORPUS_VARIABLE}, run by ${CHECKER_PYTHON_VARIABLE}`,
  () => {
    it("declares at least one instance checker", () => {
      expect(instanceCheckers.length).toBeGreaterThan(0);
    });

    it.each(instanceCheckers.map((registration) => [registration.name, registration] as const))(
      "displays each issue and context of %s on the first record that it checks",
      async (name: string, registration: CustomCheckerRegistration) => {
        const root = corpusRoot;
        if (root === null || settings === null || checkerPython === null) return;
        const [record] = await boundRecords(
          root,
          settings,
          ({ reference }) => selects(registration, reference),
          1,
        );
        expect(record, `the corpus holds a record that ${name} checks`).toBeDefined();
        if (record === undefined) return;
        const file = join(root, record.name);
        const instance = parse(record.text) as JsonValue;
        // The plugin resolves a module file from the vault, and so does the test.
        const resolved = resolveCustomCheckerModules([registration], (path) => join(root, path));
        const runner = new PythonCheckerProcess(checkerPython, resolved, TIMEOUT_MS);
        try {
          const returned = await runner.call({
            checker: name,
            value: instance,
            instance,
            path: "",
            file,
            arguments: registration.arguments ?? {},
          });
          const checkers = new CustomCheckerService(
            () => resolved,
            () => runner,
            (path) => join(root, path),
          );
          const form = await renderForm(
            new DirectoryFileSource(root),
            settings.pathRules,
            record.name,
            record.text,
            true,
            settings,
            checkers,
          );
          const snapshot = form.session.snapshot.form;
          expect(snapshot, `${record.name} opens as a form`).not.toBeNull();
          if (snapshot === null) return;

          const issues = snapshot.report.issues.filter((item) => item.checker === name);
          const contexts = snapshot.report.contexts.filter((item) => item.checker === name);
          expect(issues.map(({ message }) => message).sort()).toEqual(
            returned
              .flatMap((item) =>
                typeof item === "string" ? [item] : isLocated(item) ? [item.message] : [],
              )
              .sort(),
          );
          expect(contexts.map(({ label, value }) => `${label}: ${value}`)).toEqual(
            returned.flatMap((item) =>
              typeof item !== "string" && "kind" in item && item.kind === "context"
                ? [`${item.label}: ${item.value}`]
                : [],
            ),
          );

          let revealed = false;
          for (const item of returned.filter(isLocated)) {
            const path = namedNode(item, instance);
            if (path === null || path.length === 0) continue;
            const id = printFieldPath(path);
            const displayed = Array.from(
              element(form.container, `[data-path="${id}"]`).querySelectorAll<HTMLElement>(
                `.ekphrasis-issue[data-checker="${name}"]`,
              ),
            ).find((issue) => issue.textContent?.includes(item.message) === true);
            expect(displayed, `the finding "${item.message}" displays at ${id}`).toBeDefined();
            if (displayed === undefined) continue;
            if (item.rule !== undefined) expect(displayed.textContent).toContain(item.rule);
            for (const [property, value] of Object.entries(item.properties ?? {})) {
              expect(displayed.textContent).toContain(`${property}: ${value}`);
            }
            if (revealed) continue;
            const trail = (fieldTrail(snapshot.model, path) ?? [id]).join(" › ");
            const link = Array.from(
              form.container.querySelectorAll<HTMLElement>(".ekphrasis-field-link"),
            ).find((button) => button.textContent === trail);
            expect(link, `the summary names ${trail}`).toBeDefined();
            if (link === undefined) continue;
            form.folds.setAll(true);
            fireEvent.click(link);
            expect(form.reveals.at(-1)).toEqual(path);
            const plan = planReveal(snapshot.model, path);
            expect(plan?.id).toBe(id);
            if (plan === null) continue;
            form.folds.unfold(plan.unfold);
            expect(revealElement(form.container as HTMLElement, plan.id)).toBe(true);
            expect(
              element(form.container, `[data-path="${id}"]`).contains(document.activeElement),
            ).toBe(true);
            revealed = true;
          }
        } finally {
          await runner.close();
        }
      },
      TIMEOUT_MS * 2,
    );
  },
);
