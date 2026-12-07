/**
 * Maintenance of the index of records from the events of the vault of Obsidian.
 *
 * Obsidian reports every file of the vault as created while it loads the vault, so the index is
 * built once the layout is ready, and the events are followed from then on. After each build and
 * each change, a notice reports each new record that the index reads without the schema that its
 * binding names, and the console lists every such record. After each build, a notice reports a new
 * problem of the configuration of Anagraphe, which the console repeats.
 */
import { Notice, TFile, type Plugin, type TAbstractFile } from "obsidian";
import type { BindingProblem, RecordIndexService } from "../../application";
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
 * Reports the binding problems of `index` that its previous report did not hold: one notice for
 * the user, and one line of the console per record.
 */
async function reportBindingProblems(index: RecordIndexService): Promise<void> {
  const problems = await index.newBindingProblems();
  problems.forEach((problem) => console.warn(`ekphrasis: ${problem.message}`));
  const text = bindingProblemsNotice(problems);
  if (text !== null) new Notice(noticeText(text));
}

/** Text of the notice of new binding problems, or `null` when there is none. */
function bindingProblemsNotice(problems: readonly BindingProblem[]): string | null {
  const [first] = problems;
  if (first === undefined) return null;
  if (problems.length === 1) return `Ekphrasis: ${first.message}`;
  return (
    `Ekphrasis: the index reads ${problems.length} records without the schema that their ` +
    `binding names. ${first.message} The console lists every record.`
  );
}

/**
 * Builds the index of `index` once the layout is ready, then follows the changes of the vault.
 * Returns a promise settled once the first build is complete, whether it succeeded or failed.
 */
export function watchRecordIdentifiers(plugin: Plugin, index: RecordIndexService): Promise<void> {
  const { vault, workspace } = plugin.app;
  const apply = (change: VaultChange): void => {
    applyVaultChange(index, change, () => recordPathsOf(plugin))
      .then(() => reportBindingProblems(index))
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
 * and reports a new problem of the configuration of Anagraphe, and the new binding problems.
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
  await reportBindingProblems(index);
}

/** Rebuilds the index of `index`, and reports a failure in the console. */
export function rebuildRecordIdentifiersSoon(plugin: Plugin, index: RecordIndexService): void {
  rebuildRecordIdentifiers(plugin, index).catch(reportFailure);
}
