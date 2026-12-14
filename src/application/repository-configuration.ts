/**
 * The repository facts that the index of records takes from the configuration `anagraphe.yml` of
 * the vault, named by the setting *Anagraphe configuration*: the path of the record registry,
 * named by the section `records`, and the identifier of the vault, derived by the read package of
 * Anagraphe from the section `repository` and from the name of the folder of the vault.
 *
 * The read package validates the section `repository` and derives the identity. Ekphrasis reads
 * only the key `path` of the section `records`, whose default the package exports, and refuses
 * the section as the command line of Anagraphe does: a value other than a mapping, or a path that
 * is empty or leaves the vault. A section without the key `path` also has a defect when the vault
 * holds only the former default file, since its retired identifiers would otherwise be lost without
 * a word. Obsidian holds no Git, so the name of the remote `origin` is not
 * supplied.
 *
 * A problem is reported when the named file cannot be read whole, and when the vault ends without
 * an identity: neither a configuration nor the name of its folder gives one.
 */
import {
  deriveIdentity,
  FORMER_REGISTRY_FILE,
  IdentityError,
  readDeclaredIdentity,
  readYaml,
  REGISTRY_FILE,
  type DeclaredIdentity,
} from "@anagraphe/read";
import { resolveVaultPath } from "../domain";
import type { FileSource } from "./protocols";

/** The record registry and the identity of the vault, with the reason of a defect. */
export interface RepositoryConfiguration {
  /** Vault path of the record registry; `null` when the vault declares none. */
  readonly registry: string | null;
  /** Identifier of the vault as a repository; `null` when it has no identity. */
  readonly repository: string | null;
  /**
   * Why the configuration could not be read whole, or why the vault has no identity; `null` when
   * the configuration was read whole and the vault has an identity.
   */
  readonly problem: string | null;
}

const isMapping = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Text of the record registry at the vault path `registry`, or `null` when no such file exists.
 * The default registry is a hidden file, which the host may leave out of its file index.
 */
export function readRecordRegistry(files: FileSource, registry: string): Promise<string | null> {
  return files.readDeclared === undefined ? files.read(registry) : files.readDeclared(registry);
}

/**
 * Reads the configuration at the vault path `path`, empty when the vault declares none, for the
 * vault whose folder is named `folder`.
 */
export async function readRepositoryConfiguration(
  files: FileSource,
  path: string,
  folder: string | null,
): Promise<RepositoryConfiguration> {
  let registry: string | null = null;
  let declared: DeclaredIdentity | null = null;
  let problem: string | null = null;
  if (path !== "") {
    const text = await files.read(path);
    const reading = text === null ? null : readYaml(text);
    if (reading === null) problem = `the configuration \`${path}\` is absent`;
    else if (!reading.ok || !isMapping(reading.value)) {
      problem = `the configuration \`${path}\` holds no mapping`;
    } else {
      const records = recordRegistryOf(reading.value);
      if (typeof records === "string" || records === null) registry = records;
      else problem = `the configuration \`${path}\`: ${records.defect}`;
      if (registry !== null && !declaresPath(reading.value["records"])) {
        const defect = await formerDefault(files);
        if (defect !== null) problem = `the configuration \`${path}\`: ${defect}`;
      }
      try {
        declared = readDeclaredIdentity(reading.value["repository"]);
      } catch (error) {
        if (!(error instanceof IdentityError)) throw error;
        problem ??= `the configuration \`${path}\`: ${error.message}`;
      }
    }
  }
  try {
    const identity = deriveIdentity({ remote: null, folder, declared });
    if (identity.id === null && problem === null) problem = noIdentity(folder);
    return { registry, repository: identity.id, problem };
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    return { registry, repository: null, problem: problem ?? error.message };
  }
}

/**
 * Vault path of the record registry that the section `records` of `configuration` names: `null`
 * without the section, the default file for a section without the key `path`, or the defect of a
 * section that Anagraphe refuses, in the words of its command line.
 */
function recordRegistryOf(
  configuration: Record<string, unknown>,
): string | null | { readonly defect: string } {
  if (!("records" in configuration)) return null;
  const records = configuration["records"] ?? {};
  if (!isMapping(records)) return { defect: "records must be a mapping" };
  if (!("path" in records)) return REGISTRY_FILE;
  const declared = records["path"];
  const path =
    typeof declared === "string" && declared !== "" ? resolveVaultPath("", declared) : null;
  if (path === null || path === "") {
    return { defect: "records.path must be a non-empty path inside the vault" };
  }
  return path;
}

/** Whether the section `records` names the file of the registry. */
const declaresPath = (records: unknown): boolean => isMapping(records) && "path" in records;

/**
 * Why a section without the key `path` leaves the registry unread: the vault holds the former
 * default file alone; `null` otherwise. The registry keeps its default path, so the index reads the
 * file as soon as it is renamed.
 */
async function formerDefault(files: FileSource): Promise<string | null> {
  if ((await readRecordRegistry(files, REGISTRY_FILE)) !== null) return null;
  if ((await files.read(FORMER_REGISTRY_FILE)) === null) return null;
  return (
    `records declares no path, and the default registry is \`${REGISTRY_FILE}\`: rename ` +
    `\`${FORMER_REGISTRY_FILE}\` to \`${REGISTRY_FILE}\`, or declare ` +
    `\`records: {path: ${FORMER_REGISTRY_FILE}}\``
  );
}

/** Why a vault whose folder is named `folder` has no identity, and no configuration gives one. */
function noIdentity(folder: string | null): string {
  const name = folder === null ? "" : ` \`${folder}\``;
  return (
    `the vault has no identity: the name of its folder${name} is no repository identifier, and ` +
    "no configuration of Anagraphe declares one under `repository.id`"
  );
}
