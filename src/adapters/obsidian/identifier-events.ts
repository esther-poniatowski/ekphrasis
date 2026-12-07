/**
 * Routing of the changes of the vault to the index of records.
 *
 * A file that the read package of Anagraphe reads as a record, such as a YAML document or a
 * Markdown note, is indexed at its creation and at each change, moved at its rename and forgotten
 * at its deletion. Every changed path is also reported as a possible dependency, such as a schema
 * file, so that the records bound to that schema are indexed again. A change of a folder, whose
 * files Obsidian may not report one by one, and a change of the configuration of Anagraphe rebuild
 * the index.
 *
 * The module calls no API of Obsidian, so its routing is tested outside the host; the module
 * `identifier-watcher` translates the events of the vault into the changes below.
 */
import { formatOf } from "@anagraphe/read";
import type { RecordIndexService } from "../../application";

/** Change of one file or folder of the vault, as the events of the vault report it. */
export type VaultChange =
  | {
      readonly kind: "create" | "modify" | "delete";
      readonly path: string;
      readonly folder: boolean;
    }
  | {
      readonly kind: "rename";
      readonly path: string;
      readonly oldPath: string;
      readonly folder: boolean;
    };

/** Methods of the index service that the changes of the vault call. */
export type RecordIndexUpdates = Pick<
  RecordIndexService,
  "rebuild" | "indexFile" | "removeFile" | "renameFile" | "dependencyChanged" | "configures"
>;

/** Whether the file at `path` is a file that the read package reads, and so possibly a record. */
export const isRecordPath = (path: string): boolean => formatOf(path) !== null;

/**
 * Applies `change` to the index. A change of a folder or of the configuration of Anagraphe
 * rebuilds the index from `recordPaths`, the paths of the possible records of the vault after the
 * change.
 */
export async function applyVaultChange(
  index: RecordIndexUpdates,
  change: VaultChange,
  recordPaths: () => readonly string[],
): Promise<void> {
  if (
    change.folder ||
    index.configures(change.path) ||
    (change.kind === "rename" && index.configures(change.oldPath))
  ) {
    await index.rebuild(recordPaths());
    return;
  }
  const { path } = change;
  switch (change.kind) {
    case "create":
    case "modify":
      if (isRecordPath(path)) await index.indexFile(path);
      break;
    case "delete":
      index.removeFile(path);
      break;
    case "rename":
      if (isRecordPath(path)) await index.renameFile(change.oldPath, path);
      else index.removeFile(change.oldPath);
      await index.dependencyChanged(change.oldPath);
      break;
  }
  await index.dependencyChanged(path);
}
