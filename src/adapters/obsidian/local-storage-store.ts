/**
 * Machine store over the local storage of Obsidian, which scopes each key to the vault, so a value
 * holds for one vault on one machine and stays outside the data file of the plugin.
 */
import type { App } from "obsidian";
import type { MachineStore } from "../../application";

export class LocalStorageStore implements MachineStore {
  constructor(private readonly app: Pick<App, "loadLocalStorage" | "saveLocalStorage">) {}

  load(key: string): unknown {
    return (this.app.loadLocalStorage(key) as unknown) ?? null;
  }

  save(key: string, value: unknown): void {
    this.app.saveLocalStorage(key, value);
  }
}
