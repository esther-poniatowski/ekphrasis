/**
 * Maintenance of the index of records from the events of the vault of Obsidian.
 *
 * Obsidian reports every file of the vault as created while it loads the vault, so the index is
 * built once the layout is ready, and the events are followed from then on. After each build and
 * each change, a notice reports each new problem of the index, once while it lasts, and the console
 * lists it. After each build, the console lists every problem of the index again. After each build,
 * a notice reports a new problem of the configuration of Anagraphe, which the console repeats. A
 * failure of an update is written to the console, and a notice reports each kind of failure once
 * while it lasts, until an update completes.
 */
import { Notice, TFile, type Plugin, type TAbstractFile } from "obsidian";
import { IndexFailures, problemsNotice, type RecordIndexService } from "../../application";
import { DeclaredFileWatch, type DeclaredFileState } from "./declared-file-watch";
import { applyVaultChange, isRecordPath, type VaultChange } from "./identifier-events";
import { noticeText } from "./notice-text";

/** Vault paths of the possible records of the vault of `plugin`. */
function recordPathsOf(plugin: Plugin): string[] {
  return plugin.app.vault
    .getFiles()
    .map((file) => file.path)
    .filter(isRecordPath);
}

/** Time between two checks of a record registry left out of the file index, in milliseconds. */
const REGISTRY_CHECK_INTERVAL = 2000;

/** Failures of the updates of each index, each kind reported once while it lasts. */
const failures = new WeakMap<RecordIndexService, IndexFailures>();

function failuresOf(index: RecordIndexService): IndexFailures {
  const known = failures.get(index);
  if (known !== undefined) return known;
  const created = new IndexFailures();
  failures.set(index, created);
  return created;
}

/**
 * Reports the failure `error` of an update of `index`: in the console at each failure, and in a
 * notice once per kind of failure while it lasts.
 */
function reportFailure(index: RecordIndexService, error: unknown): void {
  console.error("ekphrasis: the index of records failed to update.", error);
  const text = failuresOf(index).failed(error);
  if (text !== null) new Notice(noticeText(text));
}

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
 * Builds the index of `index` once the layout is ready, then follows the changes of the vault, and
 * those of a record registry that Obsidian leaves out of its file index, whose state `stateOf`
 * gives. The checks of that registry start once the first build has reported its problems. Returns
 * a promise settled once the first build is complete, whether it succeeded or failed.
 */
export function watchRecordIdentifiers(
  plugin: Plugin,
  index: RecordIndexService,
  stateOf: (path: string) => Promise<DeclaredFileState>,
): Promise<void> {
  const { vault, workspace } = plugin.app;
  const apply = (change: VaultChange): void => {
    applyVaultChange(index, change, () => recordPathsOf(plugin))
      .then(() => {
        failuresOf(index).completed();
        return reportIndexProblems(index);
      })
      .catch((error: unknown) => reportFailure(index, error));
  };
  const changeOf = (kind: "create" | "modify" | "delete", file: TAbstractFile): VaultChange => ({
    kind,
    path: file.path,
    folder: !(file instanceof TFile),
  });

  const registry = new DeclaredFileWatch(() => index.registryPath, stateOf);
  let checking = false;
  const checkRegistry = (): void => {
    if (checking) return;
    checking = true;
    registry
      .check()
      .then((change) => {
        if (change !== null) apply(change);
      })
      .catch((error: unknown) => reportFailure(index, error))
      .finally(() => {
        checking = false;
      });
  };

  return new Promise((resolve) => {
    workspace.onLayoutReady(() => {
      rebuildRecordIdentifiers(plugin, index)
        .catch((error: unknown) => reportFailure(index, error))
        .finally(() => {
          registry.start();
          resolve();
        });
      plugin.registerInterval(window.setInterval(checkRegistry, REGISTRY_CHECK_INTERVAL));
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
  failuresOf(index).completed();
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

/** Rebuilds the index of `index`, and reports a failure in the console and in a notice. */
export function rebuildRecordIdentifiersSoon(plugin: Plugin, index: RecordIndexService): void {
  rebuildRecordIdentifiers(plugin, index).catch((error: unknown) => reportFailure(index, error));
}
