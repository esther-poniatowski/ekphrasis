/**
 * Optional corpus test of the setup diagnostic, on the records of a consumer, with the values
 * that the consumer supplies (`tests/support/consumer.ts`): its corpus, its configuration of
 * Ekphrasis, whose registrations hold the commands of its checkers, and the interpreter of those
 * checkers. The runtime source names no consumer project.
 *
 * The opened record is the first record of the corpus that an instance checker of the
 * configuration checks. The diagnostic must pass the checks of the registry and of the record,
 * run each checker that selects the record once, read a valid findings log, and report the
 * measured duration against the timeout. The command runs on the corpus as the plugin runs it.
 */
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FormService,
  RegistryReader,
  reportText,
  runSetupDiagnostic,
  type EkphrasisSettings,
} from "../../src/application";
import {
  AjvSchemaValidator,
  FileSchemaLoader,
  PythonSetupProbe,
  YamlDocumentParser,
} from "../../src/infrastructure";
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
import { diskVault } from "../support/disk-vault";
import { createValidation } from "../support/validation";

const settings = corpusRoot === null ? null : consumerSettings();
const instanceCheckers = (settings?.customCheckers ?? []).filter(
  (registration) => (registration.schemas ?? []).length > 0,
);
const ready =
  corpusRoot !== null && settings !== null && checkerPython !== null && instanceCheckers.length > 0;

describe.skipIf(!ready)(
  `Setup diagnostic with ${CONFIGURATION_VARIABLE} on ${CORPUS_VARIABLE}, run by ${CHECKER_PYTHON_VARIABLE}`,
  () => {
    it("passes the checks of the registry, and measures each checker of the record once", async () => {
      const root = corpusRoot;
      if (root === null || settings === null) return;
      const [record] = await boundRecords(
        root,
        settings,
        ({ reference }) => instanceCheckers.some((checker) => selects(checker, reference)),
        1,
      );
      expect(record, "the corpus holds a record that an instance checker checks").toBeDefined();
      if (record === undefined) return;
      const selected = instanceCheckers.filter((checker) => selects(checker, record.reference));

      const current = (): EkphrasisSettings => settings;
      const parser = new YamlDocumentParser();
      const { files, inspector } = diskVault(root, current);
      const registry = new RegistryReader(files, current);
      const loader = new FileSchemaLoader(files, registry);
      const state = await new FormService(parser, loader, createValidation(), current, files).open(
        record.name,
        record.text,
      );
      const report = await runSetupDiagnostic({
        settings,
        desktop: true,
        record: { path: record.name, text: record.text, state },
        registry,
        files,
        vaultName: basename(root),
        parser,
        loader,
        validator: new AjvSchemaValidator(),
        vault: inspector,
        probe: new PythonSetupProbe(),
        loadedAt: Date.now() + 60_000,
        resolveFile: (path) => join(root, path),
        now: () => Date.now(),
      });
      console.info(reportText(report));

      const failing = report.checks.filter(({ status }) => status === "fail");
      expect(failing.map(({ id, observed }) => `${id}: ${observed}`)).toEqual(
        report.checks
          .filter(({ id, status }) => status === "fail" && id.startsWith("checker.duration:"))
          .map(({ id, observed }) => `${id}: ${observed}`),
      );
      for (const id of [
        "registry.read",
        "registry.contracts",
        "registry.resources",
        "record.form",
      ]) {
        expect(report.checks.find((check) => check.id === id)?.status, id).toBe("pass");
      }
      for (const { name } of selected) {
        expect(report.checks.find(({ id }) => id === `checker.report:${name}`)?.status).toBe(
          "pass",
        );
        expect(report.checks.find(({ id }) => id === `checker.duration:${name}`)).toBeDefined();
      }
    }, 180_000);
  },
);
