/**
 * Checks of the index of records: whether the configuration of Anagraphe named by the setting
 * *Anagraphe configuration* is read whole, and whether the vault has an identity. The index reads
 * from them the record registry, whose retired identifiers lead to their successors, and the
 * identity of the vault, which a logical target names. The check reads the configuration as the
 * index reads it, through the same file boundary.
 *
 * A second check reads the record registry that the configuration names through the read package
 * of Anagraphe, as the index reads it, and reports each defect that the package records.
 */
import { readRegistry, REGISTRY_CONTRACT } from "@anagraphe/read";
import { capitalized, registryCause, registryDefects } from "../index-problems";
import type { FileSource } from "../protocols";
import { readRecordRegistry, readRepositoryConfiguration } from "../repository-configuration";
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

const REGISTRY_SUBJECT = {
  id: "index.record-registry",
  consequence: "degraded",
  dependency: "Record registry",
  affects: "the retired identifiers, which links follow to the records of their successors",
} as const satisfies CheckSubject;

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
  const registryCheck =
    registry === null ? [] : [await registryChecked(dependencies.files, registry)];
  return [
    passed(
      SUBJECT,
      path === ""
        ? `No configuration of Anagraphe is set, so the vault has no record registry, and its identity \`${repository ?? ""}\` derives from its folder.`
        : `\`${path}\` names ${named}, and the vault has the identity \`${repository ?? ""}\`.`,
    ),
    ...registryCheck,
  ];
}

/** Check of the record registry at the vault path `registry`, as the read package reads it. */
async function registryChecked(files: FileSource, registry: string): Promise<DiagnosticCheck> {
  const reading = readRegistry(await readRecordRegistry(files, registry));
  if (reading.problems.length > 0) {
    const defects = registryDefects(reading.problems);
    return notPassed(
      "fail",
      REGISTRY_SUBJECT,
      `${capitalized(registryCause(registry))}.`,
      `Correct \`${registry}\` so that it follows the contract \`${REGISTRY_CONTRACT}\`, or write it again with \`anagraphe records write\`.`,
      defects,
    );
  }
  return passed(
    REGISTRY_SUBJECT,
    reading.exists
      ? `The record registry \`${registry}\` follows the contract \`${REGISTRY_CONTRACT}\`.`
      : `The record registry \`${registry}\` is absent, so no identifier is retired.`,
  );
}
