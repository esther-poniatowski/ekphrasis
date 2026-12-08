/**
 * Guidance carried from a commented template into a schema-derived form.
 *
 * The form carries the guidance of a template when it displays, at each key of the template, the
 * admitted values that a comment lists, the instructions that a comment gives, and an example of
 * the value that a placeholder shows, as `template-guidance.ts` defines them. Two texts are
 * measured in two independent contexts:
 *
 * - small synthetic schemas exercise the detection of each guidance class;
 * - the optional corpus test loads the contracts of a consumer through the registry that its
 *   configuration names (`tests/support/consumer.ts`), and reads its templates from the folder
 *   that `EKPHRASIS_TEMPLATES` names, so Ekphrasis never copies the field guidance of a consumer
 *   into its fixtures.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { RegistryReader, type EkphrasisSettings } from "../../src/application";
import { FileSchemaLoader } from "../../src/infrastructure";
import {
  CONFIGURATION_VARIABLE,
  CORPUS_VARIABLE,
  consumerSettings,
  corpusRoot,
} from "../support/consumer";
import { DirectoryFileSource } from "../support/fixture-vault";
import { schemaSet } from "../support/schemas";
import { guidanceGaps, listedValues } from "../support/template-guidance";

/** Environment variable naming the folder of the templates of the consumer. */
const TEMPLATES_VARIABLE = "EKPHRASIS_TEMPLATES";
const templatesPath = process.env[TEMPLATES_VARIABLE] || null;
const settings = corpusRoot === null ? null : consumerSettings();
const hasTemplates =
  corpusRoot !== null &&
  settings !== null &&
  settings.schemaRegistry !== "" &&
  templatesPath !== null &&
  existsSync(templatesPath);

const GUIDANCE_SCHEMA = schemaSet({
  "guidance.schema.json": {
    type: "object",
    description: "A guided record.",
    properties: {
      status: { enum: ["open", "closed"], description: "State of the record." },
      title: { type: "string", examples: ["A concise title"] },
      tests: {
        type: "object",
        properties: { grade: { enum: ["pending", "pass"] } },
      },
    },
  },
});

const DEFECTIVE_SCHEMA = schemaSet({
  "guidance.schema.json": {
    type: "object",
    properties: {
      status: { enum: ["drafted"] },
      title: { type: "string", examples: ["A concise title"] },
      type: { const: "trial" },
      qualities: {
        type: "array",
        items: {
          type: "object",
          properties: {
            check: {
              type: "object",
              properties: { evidence: { type: "string" } },
            },
          },
        },
      },
    },
  },
});

describe("values listed by a comment", () => {
  it("reads each value around the separators, without the explanations in parentheses", () => {
    expect(listedValues("drafted | refined | settled")).toEqual(["drafted", "refined", "settled"]);
    expect(
      listedValues("essential (every check applies it) | preferred (the ranking uses it)"),
    ).toEqual(["essential", "preferred"]);
    expect(listedValues("one progress per field: open | tentative | fixed; the rest")).toEqual([
      "open",
      "tentative",
      "fixed",
    ]);
    expect(listedValues("sums up the fields above")).toEqual([]);
  });
});

describe("guidance of a form", () => {
  it("carries instructions, admitted values, and examples from a synthetic schema", () => {
    const text = [
      "# Fill this record before continuing.",
      "status: open # open | closed",
      "title: SHORT TITLE",
      "tests: # pending | pass",
      "  grade: pending",
      "",
    ].join("\n");
    expect(guidanceGaps(GUIDANCE_SCHEMA, text)).toEqual([]);
  });

  it("reports a key outside the schema, an unlisted value, a comment without instructions, and a placeholder without example", () => {
    const text = [
      "status: drafted # drafted | withdrawn",
      "title: SHORT NAME",
      "type: trial # the only type",
      "extra: 1 # unknown",
      "qualities:",
      '  - check: { evidence: "EVIDENCE OF THE VERDICT" }',
      "",
    ].join("\n");
    expect(guidanceGaps(DEFECTIVE_SCHEMA, text, { header: false })).toEqual([
      { path: "status", missing: "admitted values", detail: "withdrawn" },
      { path: "type", missing: "instructions", detail: "the only type" },
      { path: "extra", missing: "field", detail: "no field of the form holds this key" },
      {
        path: "qualities[0].check.evidence",
        missing: "example",
        detail: "EVIDENCE OF THE VERDICT",
      },
    ]);
  });
});

describe.skipIf(!hasTemplates)(
  `templates of ${TEMPLATES_VARIABLE}, by ${CONFIGURATION_VARIABLE} on ${CORPUS_VARIABLE}`,
  () => {
    it("carries every instruction, admitted value, and example of every editable template", async () => {
      if (corpusRoot === null || settings === null || templatesPath === null) return;
      const files = new DirectoryFileSource(corpusRoot);
      const current = (): EkphrasisSettings => settings;
      const registry = new RegistryReader(files, current);
      const state = await registry.read();
      expect(state.status).toBe("read");
      if (state.status !== "read") return;
      const key = settings.bindingKey;
      const failures: string[] = [];
      for (const name of readdirSync(templatesPath).filter((entry) => entry.endsWith(".yml"))) {
        const text = readFileSync(join(templatesPath, name), "utf8");
        const identifier = (parse(text) as Record<string, unknown> | null)?.[key];
        if (typeof identifier !== "string") {
          failures.push(`${name}: template names no contract`);
          continue;
        }
        const schemaPath = new Map(Object.entries(state.registry.schemas)).get(identifier);
        if (schemaPath === undefined) {
          failures.push(`${name}: registry does not resolve ${identifier}`);
          continue;
        }
        const schemas = await new FileSchemaLoader(files, registry).load(schemaPath);
        const gaps = guidanceGaps(schemas, text).filter((gap) => gap.path !== key);
        failures.push(...gaps.map((gap) => `${name}:${gap.path}: ${gap.missing} (${gap.detail})`));
      }
      expect(failures, failures.join("\n")).toEqual([]);
    });
  },
);
