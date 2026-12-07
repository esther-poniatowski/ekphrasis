/**
 * The repository facts that the index of records takes from the configuration `anagraphe.yml` of
 * the vault, named by the setting *Anagraphe configuration*: the path of the record registry,
 * named by the section `records`, and the identifier of the vault, derived by the read package of
 * Anagraphe from the section `repository` and from the name of the folder of the vault.
 *
 * The read package validates the section `repository` and derives the identity. Ekphrasis reads
 * only the key `path` of the section `records`, whose default the package exports. Obsidian holds
 * no Git, so the name of the remote `origin` is not supplied.
 *
 * A problem is reported when the named file cannot be read whole, and when the vault ends without
 * an identity: neither a configuration nor the name of its folder gives one.
 */
import {
  deriveIdentity,
  IdentityError,
  readDeclaredIdentity,
  readYaml,
  REGISTRY_FILE,
  type DeclaredIdentity,
} from "@anagraphe/read";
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
      const records = reading.value["records"];
      if (isMapping(records)) {
        registry = typeof records["path"] === "string" ? records["path"] : REGISTRY_FILE;
      }
      try {
        declared = readDeclaredIdentity(reading.value["repository"]);
      } catch (error) {
        if (!(error instanceof IdentityError)) throw error;
        problem = `the configuration \`${path}\`: ${error.message}`;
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

/** Why a vault whose folder is named `folder` has no identity, and no configuration gives one. */
function noIdentity(folder: string | null): string {
  const name = folder === null ? "" : ` \`${folder}\``;
  return (
    `the vault has no identity: the name of its folder${name} is no repository identifier, and ` +
    "no configuration of Anagraphe declares one under `repository.id`"
  );
}
