/**
 * Optional corpus test of structural edits, on the records of a consumer, with the values that the
 * consumer supplies (`tests/support/consumer.ts`): its corpus, read and never modified, and its
 * configuration of Ekphrasis, which binds the records to their schemas. The first record of each
 * contract, `PER_CONTRACT` records at most, bounds the duration on a large corpus. Each of those
 * records that opens as a form receives the structural commits of the golden test of byte preservation, each on its
 * original text, and every written commit must keep the comments and change no byte outside its
 * collection.
 */
import { describe, expect, it } from "vitest";
import { CommitService } from "../../src/application";
import { YamlDocumentParser, YamlSourceEditor } from "../../src/infrastructure";
import {
  CONFIGURATION_VARIABLE,
  CORPUS_VARIABLE,
  boundRecords,
  consumerSettings,
  consumerVault,
  corpusRoot,
} from "../support/consumer";
import { checkStructuralCommits } from "../support/golden-edits";
import { createValidation } from "../support/validation";

const settings = corpusRoot === null ? null : consumerSettings();
/** Records checked per contract, so that every contract is covered in a bounded time. */
const PER_CONTRACT = 1;
const commits = new CommitService(
  new YamlDocumentParser(),
  new YamlSourceEditor(),
  createValidation(),
);

describe.skipIf(corpusRoot === null || settings === null)(
  `records of ${CORPUS_VARIABLE} bound by ${CONFIGURATION_VARIABLE}`,
  () => {
    it("edits the collections of every bound record without touching another byte", async () => {
      if (corpusRoot === null || settings === null) return;
      const forms = consumerVault(corpusRoot, settings).forms();
      const counts = new Map<string, number>();
      const records = await boundRecords(corpusRoot, settings, ({ reference }) => {
        const count = counts.get(reference) ?? 0;
        counts.set(reference, count + 1);
        return count < PER_CONTRACT;
      });
      const failures: string[] = [];
      let written = 0;
      for (const { name, text } of records) {
        const state = await forms.open(name, text);
        if (state.status !== "form") {
          console.log(`${name}: skipped, since it does not open as a form (${state.status}).`);
          continue;
        }
        const outcome = checkStructuralCommits(commits, state, text);
        failures.push(...outcome.failures.map((failure) => `${name}: ${failure}`));
        written += outcome.written;
      }
      console.log(`${records.length} records, ${written} structural commits written.`);
      expect(failures, failures.join("\n")).toEqual([]);
      expect(written).toBeGreaterThan(0);
    }, 1_800_000);
  },
);
