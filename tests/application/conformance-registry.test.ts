/**
 * The conformance cases of the record registry of Anagraphe, `record-registry.yml`, run on the
 * index of records of Ekphrasis.
 *
 * Each check case of the targets is a vault: its files, and the configuration `anagraphe.yml`
 * written from its sections, which the setting *Anagraphe configuration* names. The index reads
 * the vault through the binding, the schema loading and the reading of the configuration of
 * Ekphrasis. Each value of a target field of a record yields the findings that its destination
 * names, and those findings equal the findings of the case of the same kinds. The verdicts on the
 * contract of a target are left out: Ekphrasis does not check them. The documents are read by the
 * parser of registries that Ekphrasis bundles.
 *
 * The check cases of the records are left out, as in the tests of the package: they compare the
 * registry with its generation, which belongs to the write side of Anagraphe.
 */
import {
  pointer,
  readDeclarations,
  readRegistry,
  readTarget,
  readYaml,
  valuesAt,
  type TargetField,
} from "@anagraphe/read";
import { describe, expect, it } from "vitest";
import {
  BindingService,
  DEFAULT_SETTINGS,
  RecordIndexService,
  RegistryReader,
  type EkphrasisSettings,
} from "../../src/application";
import { FileSchemaLoader, YamlDocumentParser } from "../../src/infrastructure";
import { CONFORMANCE_VARIABLE, casesOf, suite } from "../support/anagraphe-conformance";
import { MemoryFileSource } from "../support/fixture-vault";

const SUITE = suite("record-registry.yml");

/** One finding: its file, its kind and its JSON Pointer. */
type Finding = readonly [file: string, kind: string, locus: string];

interface DocumentCase {
  readonly id: string;
  readonly text: string;
  readonly invalid: readonly string[];
}

interface CheckCase {
  readonly id: string;
  readonly check: "records" | "targets";
  readonly sections?: Record<string, unknown>;
  readonly files: Record<string, string>;
  readonly remove?: readonly string[];
  readonly issues: readonly Finding[];
}

/** Kinds of the findings that the destination of a target decides. */
const DESTINATION_KINDS: ReadonlySet<string> = new Set([
  "invalid-target",
  "unverified-target",
  "unknown-record",
  "retired-target",
  "renamed-target",
  "unknown-unit",
  "ambiguous-unit",
]);

/** Vault paths of the configuration of Anagraphe and of the schema registry. */
const CONFIGURATION = "anagraphe.yml";
const SCHEMA_REGISTRY = "specs/schema-registry.yml";

const DOCUMENTS = casesOf<DocumentCase>(SUITE, "documents");
const TARGET_CASES = casesOf<CheckCase>(SUITE, "cases").filter(
  (check) => check.check === "targets",
);

/** Files of the vault of `check`: the shared files, without those it removes, under its own. */
function vaultOf(check: CheckCase): Record<string, string> {
  const shared = Object.entries(SUITE?.["files"] as Record<string, string>).filter(
    ([path]) => !(check.remove ?? []).includes(path),
  );
  const sections = check.sections ?? (SUITE?.["sections"] as Record<string, unknown>);
  return {
    ...Object.fromEntries(shared),
    ...check.files,
    [CONFIGURATION]: `${JSON.stringify(sections)}\n`,
  };
}

/**
 * Target fields of the record at `path`, declared by the schema document that Ekphrasis binds it
 * to. The test reads the declarations from that document alone, as the read package does for an
 * address that the schema registry does not map; the schema loader of Ekphrasis rejects such an
 * address, and Ekphrasis itself reads the targets that a graph presentation names.
 */
async function targetFields(
  bindings: BindingService,
  vault: Record<string, string>,
  path: string,
  text: string,
): Promise<readonly TargetField[]> {
  const result = await bindings.resolve(path, text);
  if (result.status !== "bound") return [];
  const { schemaPath } = result.binding;
  const reading = readYaml(vault[schemaPath] ?? "");
  const document = reading.ok ? reading.value : undefined;
  return readDeclarations({
    root: schemaPath,
    document: (key) => (key === schemaPath ? document : undefined),
    locate: () => null,
    dependencies: [schemaPath],
  }).targets;
}

/** Findings that the destination of each target of the record at `path` names. */
function destinationFindings(
  index: RecordIndexService,
  path: string,
  field: TargetField,
  record: unknown,
): Finding[] {
  const findings: Finding[] = [];
  for (const { keys, value } of valuesAt(record, field.path)) {
    const at = pointer(...keys);
    const isMapping = typeof value === "object" && value !== null && !Array.isArray(value);
    if (field.conditional && !isMapping) continue;
    const reading = readTarget(value);
    if (!reading.ok) {
      findings.push([path, "invalid-target", at]);
      continue;
    }
    if (index.resolve(reading.target)?.status === "renamed") {
      findings.push([path, "renamed-target", at]);
    }
    const destination = index.destination(reading.target);
    switch (destination?.status) {
      case "unverified":
        findings.push([path, "unverified-target", at]);
        break;
      case "unknown":
        findings.push([path, "unknown-record", at]);
        break;
      case "retired":
        findings.push([path, "retired-target", at]);
        break;
      case "unknown-unit":
      case "ambiguous-unit":
        findings.push([path, destination.status, at]);
        break;
      default:
        break;
    }
  }
  return findings;
}

/** Sorts findings as Python sorts lists of strings. */
function sorted(findings: readonly Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    for (let position = 0; position < 3; position += 1) {
      const [x, y] = [a[position] ?? "", b[position] ?? ""];
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  });
}

describe.skipIf(SUITE === null)(
  `the record registry of Anagraphe (${CONFORMANCE_VARIABLE})`,
  () => {
    describe.each(DOCUMENTS)("the document $id", (document) => {
      it("states the pointers of its defects, and holds entries only when valid", () => {
        const reading = readRegistry(document.text);
        expect(reading.problems.map((problem) => problem.pointer)).toEqual(document.invalid);
        expect(reading.registry === null).toBe(document.invalid.length > 0);
      });
    });

    describe.each(TARGET_CASES)("the check case $id", (check) => {
      it("yields the findings of the case that the destination of a target decides", async () => {
        const vault = vaultOf(check);
        const settings = (): EkphrasisSettings => ({
          ...DEFAULT_SETTINGS,
          schemaRegistry: SCHEMA_REGISTRY,
          anagrapheConfiguration: CONFIGURATION,
        });
        const files = new MemoryFileSource(vault);
        const parser = new YamlDocumentParser();
        const registry = new RegistryReader(files, settings);
        const loader = new FileSchemaLoader(files, registry);
        // The folder of the vault gives its identity to a case without the section `repository`.
        const index = new RecordIndexService(parser, files, loader, settings, () => "lab");
        await index.rebuild(Object.keys(vault));
        expect(index.configurationProblem).toBeNull();

        const bindings = new BindingService(files, settings);
        const findings: Finding[] = [];
        for (const [path, text] of Object.entries(vault).sort()) {
          if (!/\.ya?ml$/.test(path) || path === CONFIGURATION) continue;
          const reading = readYaml(text);
          if (!reading.ok) continue;
          for (const field of await targetFields(bindings, vault, path, text)) {
            findings.push(...destinationFindings(index, path, field, reading.value));
          }
        }
        const expected = check.issues.filter(([, kind]) => DESTINATION_KINDS.has(kind));
        expect(sorted(findings)).toEqual(sorted(expected));
      });
    });
  },
);
