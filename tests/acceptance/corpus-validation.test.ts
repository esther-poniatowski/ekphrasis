/**
 * Optional corpus test of validation, on the records of a consumer, with the values that the
 * consumer supplies (`tests/support/consumer.ts`): its corpus, read and never modified, and its
 * configuration of Ekphrasis, which binds the records to their schemas.
 *
 * Each record that the configuration binds opens through the form service: its schema loads and
 * compiles, and its form holds no schema issue. The issues found, and the records whose text
 * fails to parse, are printed, since the records of a consumer may hold work in progress.
 */
import { describe, expect, it } from "vitest";
import {
  CONFIGURATION_VARIABLE,
  CORPUS_VARIABLE,
  boundRecords,
  consumerSettings,
  consumerVault,
  corpusRoot,
} from "../support/consumer";

const settings = corpusRoot === null ? null : consumerSettings();

describe.skipIf(corpusRoot === null || settings === null)(
  `records of ${CORPUS_VARIABLE} bound by ${CONFIGURATION_VARIABLE}`,
  () => {
    it("opens every bound record as a form without schema issue", async () => {
      if (corpusRoot === null || settings === null) return;
      const forms = consumerVault(corpusRoot, settings).forms();
      const records = await boundRecords(corpusRoot, settings);
      expect(records.length, "the configuration binds at least one record").toBeGreaterThan(0);
      const failures: string[] = [];
      let validated = 0;
      for (const { name, text } of records) {
        const state = await forms.open(name, text);
        if (state.status === "parse-error") {
          console.log(`${name}: skipped, since its text fails to parse: ${state.error.message}`);
          continue;
        }
        if (state.status !== "form") {
          const reason =
            state.status === "schema-error"
              ? state.error.message
              : state.status === "invalid-binding"
                ? state.reason
                : state.status;
          failures.push(`${name}: the form does not open (${state.status}: ${reason})`);
          continue;
        }
        failures.push(
          ...[...state.model.schemaIssues, ...state.report.schemaIssues].map(
            ({ path, message }) => `${name}:${path}: schema issue: ${message}`,
          ),
        );
        validated += 1;
        for (const issue of state.report.issues)
          console.log(`${name}: ${issue.id}: ${issue.message}`);
      }
      console.log(`${validated} records validated.`);
      expect(failures, failures.join("\n")).toEqual([]);
    }, 300_000);
  },
);
