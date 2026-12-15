/**
 * Changes of a file that the configuration of the vault names and that Obsidian leaves out of its
 * file index, such as the hidden record registry. The vault reports no event for such a file, so
 * its state is compared at each check with the state seen before.
 *
 * The module calls no API of Obsidian, so it is tested outside the host; the module
 * `identifier-watcher` runs the checks.
 */
import type { VaultChange } from "./identifier-events";

/**
 * State of a file: `indexed` when the vault reports its changes itself, `absent`, or its
 * modification time and its size.
 */
export type DeclaredFileState = "indexed" | "absent" | `${number}:${number}`;

export class DeclaredFileWatch {
  private seen: { readonly path: string; readonly state: DeclaredFileState } | null = null;
  private started = false;

  /**
   * @param path Vault path of the declared file, `null` when the vault declares none.
   * @param stateOf State of the file at a vault path.
   */
  constructor(
    private readonly path: () => string | null,
    private readonly stateOf: (path: string) => Promise<DeclaredFileState>,
  ) {}

  /**
   * Lets the checks report changes, once the first reading of the file is complete and its problems
   * are reported. A check that ran during that reading would apply a change to an index still being
   * built, whose problems it would then report as new before the build reports them all.
   */
  start(): void {
    this.started = true;
  }

  /**
   * Change of the declared file since the previous check, or `null` when there is none, when the
   * vault reports it, or before `start`. The first check of a path reports the file as changed,
   * since a change may have followed its first reading.
   */
  async check(): Promise<VaultChange | null> {
    if (!this.started) return null;
    const path = this.path();
    if (path === null) {
      this.seen = null;
      return null;
    }
    const state = await this.stateOf(path);
    if (this.seen?.path === path && this.seen.state === state) return null;
    this.seen = { path, state };
    if (state === "indexed") return null;
    return { kind: state === "absent" ? "delete" : "modify", path, folder: false };
  }
}
