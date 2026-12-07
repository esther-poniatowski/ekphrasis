/**
 * Optional acceptance test of record creation against the registry of a consumer, with the values
 * that the consumer supplies (`tests/support/consumer.ts`): its corpus and its configuration of
 * Ekphrasis, which names its registry. The corpus is read but never modified: each created value
 * remains in memory and is opened through an overlay file source.
 *
 * Each contract that the registry offers for creation yields a record that opens as a form bound
 * by its contract field, and the form initially displays exactly the keys of the created record.
 */
import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import {
  FormService,
  InstanceCreationService,
  type EkphrasisSettings,
  type FileSource,
  type InstanceStore,
} from "../../src/application";
import type { JsonObject } from "../../src/domain";
import { FileSchemaLoader } from "../../src/infrastructure";
import {
  CONFIGURATION_VARIABLE,
  CORPUS_VARIABLE,
  consumerSettings,
  consumerVault,
  corpusRoot,
} from "../support/consumer";
import { createValidation } from "../support/validation";

const settings = corpusRoot === null ? null : consumerSettings();
const ready = corpusRoot !== null && settings !== null && settings.schemaRegistry !== "";
const CREATED = "ekphrasis-created-record.yml";

class MemoryStore implements InstanceStore {
  value: JsonObject | null = null;

  exists(): Promise<boolean> {
    return Promise.resolve(false);
  }

  create(_path: string, value: JsonObject): Promise<void> {
    this.value = value;
    return Promise.resolve();
  }
}

describe.skipIf(!ready)(
  `record creation from ${CONFIGURATION_VARIABLE} on ${CORPUS_VARIABLE}`,
  () => {
    it("creates a record of each creatable contract and opens its form without changing the corpus", async () => {
      if (corpusRoot === null || settings === null) return;
      const { files: directory, parser, registry, loader } = consumerVault(corpusRoot, settings);
      const available = await new InstanceCreationService(
        registry,
        loader,
        new MemoryStore(),
      ).availableSchemas();
      expect(available.length, "the registry offers a contract for creation").toBeGreaterThan(0);

      const failures: string[] = [];
      for (const { identifier } of available) {
        const store = new MemoryStore();
        await new InstanceCreationService(registry, loader, store).create(identifier, CREATED);
        if (store.value === null) {
          failures.push(`${identifier}: no record created`);
          continue;
        }
        const created = stringify(store.value, { lineWidth: 0 });
        const files: FileSource = {
          read: (path) => (path === CREATED ? Promise.resolve(created) : directory.read(path)),
        };
        const current = (): EkphrasisSettings => settings;
        const forms = new FormService(
          parser,
          new FileSchemaLoader(files, registry),
          createValidation(),
          current,
          files,
        );
        const state = await forms.open(CREATED, created);
        if (state.status !== "form" || state.binding.source !== "schema-field") {
          failures.push(`${identifier}: the created record does not open as a bound form`);
          continue;
        }
        if (state.model.root.kind !== "group") continue;
        const initialKeys = Object.keys(store.value).filter((key) => key !== settings.bindingKey);
        const displayed = state.model.root.children
          .filter((field) => field.required || field.node !== null)
          .map((field) => field.key);
        if (JSON.stringify(displayed) !== JSON.stringify(initialKeys)) {
          failures.push(
            `${identifier}: displays ${displayed.join(", ")}, created ${initialKeys.join(", ")}`,
          );
        }
      }
      expect(failures, failures.join("\n")).toEqual([]);
    }, 300_000);
  },
);
