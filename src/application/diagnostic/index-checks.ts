/**
 * Check of the index of records: whether the configuration of Anagraphe named by the setting
 * *Anagraphe configuration* is read whole, and whether the vault has an identity. The index reads
 * from them the record registry, whose retired identifiers lead to their successors, and the
 * identity of the vault, which a logical target names. The check reads the configuration as the
 * index reads it, through the same file boundary.
 */
import type { FileSource } from "../protocols";
import { readRepositoryConfiguration } from "../repository-configuration";
import type { EkphrasisSettings } from "../settings";
import { notPassed, passed, type CheckSubject, type DiagnosticCheck } from "./report";

const SUBJECT = {
  id: "index.configuration",
  consequence: "degraded",
  dependency: "Configuration of Anagraphe",
  affects: "the record registry and the identity of the vault, which logical targets read",
} as const satisfies CheckSubject;

export interface IndexCheckDependencies {
  readonly settings: EkphrasisSettings;
  readonly files: FileSource;
  /** Name of the folder of the vault, from which its identity derives without a declaration. */
  readonly vaultName: string | null;
}

export async function indexChecks(
  dependencies: IndexCheckDependencies,
): Promise<readonly DiagnosticCheck[]> {
  const path = dependencies.settings.anagrapheConfiguration;
  const { registry, repository, problem } = await readRepositoryConfiguration(
    dependencies.files,
    path,
    dependencies.vaultName,
  );
  if (problem !== null) {
    return [
      notPassed(
        "fail",
        SUBJECT,
        `The index of records falls back to its defaults, since ${problem}.`,
        path === ""
          ? "Set *Anagraphe configuration* to the file `anagraphe.yml` of the vault, whose section `repository` declares the identifier of the vault."
          : `Correct \`${path}\`, or the setting *Anagraphe configuration* that names it, so that the file holds a mapping whose section \`repository\` reads.`,
        [problem],
      ),
    ];
  }
  const named = registry === null ? "no record registry" : `the record registry \`${registry}\``;
  return [
    passed(
      SUBJECT,
      path === ""
        ? `No configuration of Anagraphe is set, so the vault has no record registry, and its identity \`${repository ?? ""}\` derives from its folder.`
        : `\`${path}\` names ${named}, and the vault has the identity \`${repository ?? ""}\`.`,
    ),
  ];
}
