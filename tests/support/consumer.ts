/**
 * Values that a consumer supplies to the optional tests run against its records. Ekphrasis names
 * no consumer and fixes none of its paths or commands: each value comes from an environment
 * variable, and a test that needs a value is skipped without it.
 *
 * - `EKPHRASIS_CORPUS`: the root of the repository of the consumer, read and never modified;
 * - `EKPHRASIS_CONFIGURATION`: the configuration of Ekphrasis of the consumer, a file of format
 *   `ekphrasis:configuration@1`, which names its registry, its path rules and its checkers, the
 *   command of each checker included;
 * - `EKPHRASIS_CHECKER_PYTHON`: the interpreter of the environment where the checkers of the
 *   consumer run, a setting of one machine that the configuration leaves out.
 */
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { projectConfiguration } from "../../packages/configuration/src/projection";
import {
  BindingService,
  FormService,
  RegistryReader,
  parseSettings,
  type CustomCheckerRegistration,
  type CustomCheckerService,
  type EkphrasisSettings,
} from "../../src/application";
import { GlobPattern } from "../../src/domain";
import { FileSchemaLoader, YamlDocumentParser } from "../../src/infrastructure";
import { DirectoryFileSource } from "./fixture-vault";
import { createValidation } from "./validation";
import { CORPUS_VARIABLE, readYamlFiles, type YamlFile } from "./yaml-files";

export { CORPUS_VARIABLE };

/** Environment variable naming the configuration of Ekphrasis of the consumer. */
export const CONFIGURATION_VARIABLE = "EKPHRASIS_CONFIGURATION";

/** Environment variable naming the interpreter of the checkers of the consumer. */
export const CHECKER_PYTHON_VARIABLE = "EKPHRASIS_CHECKER_PYTHON";

/** Root of the repository of the consumer, or `null` when the consumer names none. */
export const corpusRoot: string | null = process.env[CORPUS_VARIABLE] || null;

/** Interpreter of the checkers of the consumer, or `null` when the consumer names none. */
export const checkerPython: string | null = process.env[CHECKER_PYTHON_VARIABLE] || null;

/**
 * Settings of the plugin projected from the configuration of the consumer, as a tool installing
 * the plugin projects them, the root of the repository being the root of the vault; `null` when
 * the consumer names no configuration.
 */
export function consumerSettings(): EkphrasisSettings | null {
  const path = process.env[CONFIGURATION_VARIABLE];
  if (path === undefined || path === "") return null;
  const document = parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  const settings = parseSettings(projectConfiguration(document, ""));
  return checkerPython === null ? settings : { ...settings, pythonInterpreter: checkerPython };
}

/** The repository of the consumer read as a vault, under the settings of the consumer. */
export interface ConsumerVault {
  readonly files: DirectoryFileSource;
  readonly parser: YamlDocumentParser;
  readonly registry: RegistryReader;
  readonly loader: FileSchemaLoader;
  /** Form service of the vault, which runs `checkers` when given, as the plugin runs them. */
  forms(checkers?: CustomCheckerService | null): FormService;
}

/** The repository at `root` read as a vault under `settings`. */
export function consumerVault(root: string, settings: EkphrasisSettings): ConsumerVault {
  const files = new DirectoryFileSource(root);
  const parser = new YamlDocumentParser();
  const current = (): EkphrasisSettings => settings;
  const registry = new RegistryReader(parser, files, current);
  const loader = new FileSchemaLoader(files, registry);
  return {
    files,
    parser,
    registry,
    loader,
    forms: (checkers = null) =>
      new FormService(parser, loader, createValidation(), current, files, checkers),
  };
}

/** Whether `registration` checks the records bound by the reference `reference`. */
export function selects(registration: CustomCheckerRegistration, reference: string): boolean {
  return (registration.schemas ?? []).some((pattern) =>
    new GlobPattern(pattern).matches(reference),
  );
}

/** A record of the corpus with the reference that binds it. */
export interface BoundRecord extends YamlFile {
  readonly reference: string;
}

/** Whether Obsidian indexes the file at `path`: it indexes no file under a hidden folder. */
function indexed(path: string): boolean {
  return !path.split("/").some((segment) => segment.startsWith("."));
}

/**
 * Records of the repository at `root` that `settings` binds, with their references, in a stable
 * order; at most `limit` of them, among those that `keep` admits. Only the files that Obsidian
 * indexes count, since the plugin sees no other file.
 */
export async function boundRecords(
  root: string,
  settings: EkphrasisSettings,
  keep: (record: BoundRecord) => boolean = () => true,
  limit = Infinity,
): Promise<BoundRecord[]> {
  const bindings = new BindingService(
    new YamlDocumentParser(),
    new DirectoryFileSource(root),
    () => settings,
  );
  const records: BoundRecord[] = [];
  for (const file of readYamlFiles(root)) {
    if (records.length >= limit) break;
    if (!indexed(file.name)) continue;
    const result = await bindings.resolve(file.name, file.text);
    if (result.status !== "bound") continue;
    const record = { ...file, reference: result.binding.reference };
    if (keep(record)) records.push(record);
  }
  return records;
}
