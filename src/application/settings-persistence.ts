/**
 * Persistence of the settings, divided by the owner of each value. The data file of the plugin
 * holds the settings shared by every machine that opens the vault, which a repository may track
 * and project from its configuration. The machine store holds the values that vary from one
 * machine to another: the Python interpreter, an absolute path of the machine, and the record
 * that the outline was placed, a state of the interface.
 *
 * Versions up to 0.6.0 wrote both machine values into the data file. A load copies each legacy
 * value into the machine store when that store holds none, and a save never writes them into the
 * data file, so the next save removes them from it.
 */
import type { MachineStore, PluginDataFile } from "./protocols";
import { readSettings, type EkphrasisSettings, type SettingsReading } from "./settings";

/** Keys of the machine store, namespaced by the identifier of the plugin. */
export const MACHINE_STORE_KEYS = {
  pythonInterpreter: "ekphrasis:python-interpreter",
  outlinePlaced: "ekphrasis:outline-placed",
} as const;

/** Keys under which versions up to 0.6.0 wrote the machine values into the data file. */
const LEGACY_DATA_KEYS = {
  pythonInterpreter: "pythonInterpreter",
  outlinePlaced: "outlinePlaced",
} as const;

/** Settings read from both stores, with the record of the placement of the outline. */
export interface StoredSettings extends SettingsReading {
  /** Whether the outline was placed at an earlier load, in this vault on this machine. */
  readonly outlinePlaced: boolean;
}

/** Data written into the data file of the plugin: every setting except those of the machine. */
export function sharedSettings(settings: EkphrasisSettings): Record<string, unknown> {
  const shared: Record<string, unknown> = { ...settings };
  delete shared[LEGACY_DATA_KEYS.pythonInterpreter];
  return shared;
}

export class SettingsPersistence {
  constructor(
    private readonly dataFile: PluginDataFile,
    private readonly machine: MachineStore,
  ) {}

  /**
   * Settings of the data file, with the machine values of the machine store. A machine value
   * that the store lacks, or holds in a malformed form, is taken from the legacy key of the data
   * file and copied into the store; without a legacy value it takes its default.
   */
  async load(): Promise<StoredSettings> {
    const data = await this.dataFile.load();
    const reading = readSettings(data);
    const legacy = isRecord(data) ? data : {};
    const pythonInterpreter =
      this.machineValue(
        MACHINE_STORE_KEYS.pythonInterpreter,
        legacy[LEGACY_DATA_KEYS.pythonInterpreter],
        isText,
      ) ?? reading.settings.pythonInterpreter;
    const outlinePlaced =
      this.machineValue(
        MACHINE_STORE_KEYS.outlinePlaced,
        legacy[LEGACY_DATA_KEYS.outlinePlaced],
        isBoolean,
      ) ?? false;
    return {
      settings: { ...reading.settings, pythonInterpreter },
      dropped: reading.dropped,
      outlinePlaced,
    };
  }

  /**
   * Writes the shared settings into the data file, and the interpreter into the machine store
   * when it differs from the stored one, an absent value counting as empty.
   */
  async save(settings: EkphrasisSettings): Promise<void> {
    const key = MACHINE_STORE_KEYS.pythonInterpreter;
    const stored = this.machine.load(key);
    if ((stored ?? "") !== settings.pythonInterpreter) {
      this.machine.save(key, settings.pythonInterpreter);
    }
    await this.dataFile.save(sharedSettings(settings));
  }

  /** Records that the outline was placed, in this vault on this machine. */
  recordOutlinePlaced(): void {
    this.machine.save(MACHINE_STORE_KEYS.outlinePlaced, true);
  }

  /**
   * Value of the machine store under `key` when `accepts` admits it; otherwise the legacy value
   * of the data file, copied into the store, when `accepts` admits it; otherwise `undefined`.
   */
  private machineValue<T>(
    key: string,
    legacy: unknown,
    accepts: (value: unknown) => value is T,
  ): T | undefined {
    const stored = this.machine.load(key);
    if (accepts(stored)) return stored;
    if (!accepts(legacy)) return undefined;
    this.machine.save(key, legacy);
    return legacy;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}
