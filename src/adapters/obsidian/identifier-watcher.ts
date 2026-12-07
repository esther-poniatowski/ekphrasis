/**
 * Maintenance of the index of records from the events of the vault of Obsidian.
 *
 * Obsidian reports every file of the vault as created while it loads the vault, so the index is
 * built once the layout is ready, and the events are followed from then on. After each build and
 * each change, a notice reports each new problem of the index, once while it lasts, and the console
 * lists it. After each build, the console lists every problem of the index again. After each build,
 * a notice reports a new problem of the configuration of Anagraphe, which the console repeats.
 */
import { Notice, TFile, type Plugin, type TAbstractFile } from "obsidian";
import { problemsNotice, type RecordIndexService } from "../../application";
import { applyVaultChange, isRecordPath, type VaultChange } from "./identifier-events";
import { noticeText } from "./notice-text";

/** Vault paths of the possible records of the vault of `plugin`. */
function recordPathsOf(plugin: Plugin): string[] {
  return plugin.app.vault
    .getFiles()
    .map((file) => file.path)
    .filter(isRecordPath);
}

const reportFailure = (error: unknown): void => {
  console.error("ekphrasis: the index of records failed to update.", error);
};

/**
 * Reports the problems of `index` that its previous report did not hold in one notice for the
 * user. The console lists each of them, or each problem of the index when `every` holds, as after
 * a build.
 */
async function reportIndexProblems(index: RecordIndexService, every = false): Promise<void> {
  const problems = await index.newIndexProblems();
  const listed = every ? await index.indexProblems() : problems;
  listed.forEach((problem) => console.warn(`ekphrasis: ${problem.message}`));
  const text = problemsNotice(problems);
  if (text !== null) new Notice(noticeText(text));
}

/**
 * Builds the index of `index` once the layout is ready, then follows the changes of the vault.
 * Returns a promise settled once the first build is complete, whether it succeeded or failed.
 */
export function watchRecordIdentifiers(plugin: Plugin, index: RecordIndexService): Promise<void> {
  const { vault, workspace } = plugin.app;
  const apply = (change: VaultChange): void => {
    applyVaultChange(index, change, () => recordPathsOf(plugin))
      .then(() => reportIndexProblems(index))
      .catch(reportFailure);
  };
  const changeOf = (kind: "create" | "modify" | "delete", file: TAbstractFile): VaultChange => ({
    kind,
    path: file.path,
    folder: !(file instanceof TFile),
  });

  return new Promise((resolve) => {
    workspace.onLayoutReady(() => {
      rebuildRecordIdentifiers(plugin, index).catch(reportFailure).finally(resolve);
      plugin.registerEvent(vault.on("create", (file) => apply(changeOf("create", file))));
      plugin.registerEvent(vault.on("modify", (file) => apply(changeOf("modify", file))));
      plugin.registerEvent(vault.on("delete", (file) => apply(changeOf("delete", file))));
      plugin.registerEvent(
        vault.on("rename", (file, oldPath) =>
          apply({ kind: "rename", path: file.path, oldPath, folder: !(file instanceof TFile) }),
        ),
      );
    });
  });
}

/**
 * Rebuilds the index of `index` from every possible record, as after a change of the path rules,
 * and reports a new problem of the configuration of Anagraphe, and the problems of the index.
 */
export async function rebuildRecordIdentifiers(
  plugin: Plugin,
  index: RecordIndexService,
): Promise<void> {
  await index.rebuild(recordPathsOf(plugin));
  if (index.configurationProblem !== null) {
    console.warn(`ekphrasis: ${index.configurationProblem}.`);
  }
  const problem = index.newConfigurationProblem();
  if (problem !== null) {
    new Notice(
      noticeText(`Ekphrasis: the index of records falls back to its defaults, since ${problem}.`),
    );
  }
  await reportIndexProblems(index, true);
}

/** Rebuilds the index of `index`, and reports a failure in the console. */
export function rebuildRecordIdentifiersSoon(plugin: Plugin, index: RecordIndexService): void {
  rebuildRecordIdentifiers(plugin, index).catch(reportFailure);
}
