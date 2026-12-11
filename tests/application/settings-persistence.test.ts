/**
 * Persistence of the settings divided by owner: the data file holds the settings shared by every
 * machine, and the machine store holds the Python interpreter and the record that the outline was
 * placed. The data file is written as Obsidian writes `data.json`, as JSON indented by two spaces,
 * so that a byte comparison of its text detects any change of a key, a value or their order.
 */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  SettingsPersistence,
  type EkphrasisSettings,
  type MachineStore,
  type PluginDataFile,
} from "../../src/application";

const INTERPRETER_KEY = "ekphrasis:python-interpreter";
const OUTLINE_KEY = "ekphrasis:outline-placed";

class TextDataFile implements PluginDataFile {
  constructor(public text: string | null) {}

  load(): Promise<unknown> {
    return Promise.resolve(this.text === null ? null : (JSON.parse(this.text) as unknown));
  }

  save(data: unknown): Promise<void> {
    this.text = JSON.stringify(data, null, 2);
    return Promise.resolve();
  }
}

class MapMachineStore implements MachineStore {
  readonly values = new Map<string, unknown>();

  constructor(entries: Readonly<Record<string, unknown>> = {}) {
    for (const [key, value] of Object.entries(entries)) this.values.set(key, value);
  }

  load(key: string): unknown {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  save(key: string, value: unknown): void {
    if (value === null) this.values.delete(key);
    else this.values.set(key, value);
  }
}

/** Settings of a repository, with values away from the defaults. */
const SETTINGS: EkphrasisSettings = {
  ...DEFAULT_SETTINGS,
  schemaRegistry: "specs/schema-registry.yml",
  commitDelay: 1500,
  customCheckers: [{ name: "check", module: "checks.py", function: "run" }],
};

/** Text of a data file holding the shared settings only, in the order of the settings. */
const SHARED_TEXT = JSON.stringify(
  Object.fromEntries(Object.entries(SETTINGS).filter(([key]) => key !== "pythonInterpreter")),
  null,
  2,
);

/** Text of a data file written by 0.6.0, which held both machine values. */
const legacyText = (interpreter: string, outlinePlaced: boolean): string =>
  JSON.stringify({ ...SETTINGS, pythonInterpreter: interpreter, outlinePlaced }, null, 2);

describe("SettingsPersistence", () => {
  it.each(["", "/machine/bin/python"])(
    "leaves a data file of shared settings byte-identical through a load and a save, the machine interpreter being %j",
    async (interpreter) => {
      const file = new TextDataFile(SHARED_TEXT);
      const persistence = new SettingsPersistence(
        file,
        new MapMachineStore({ [INTERPRETER_KEY]: interpreter }),
      );
      const { settings } = await persistence.load();
      await persistence.save(settings);
      expect(file.text).toBe(SHARED_TEXT);
      await persistence.save({ ...settings, pythonInterpreter: "/changed/bin/python" });
      expect(file.text).toBe(SHARED_TEXT);
    },
  );

  it("reads the interpreter of a legacy data file, and the next save drops both machine values", async () => {
    const file = new TextDataFile(legacyText("/x/python", true));
    const machine = new MapMachineStore();
    const persistence = new SettingsPersistence(file, machine);
    const stored = await persistence.load();
    expect(stored.settings.pythonInterpreter).toBe("/x/python");
    expect(stored.outlinePlaced).toBe(true);
    expect(stored.dropped).toEqual([]);
    expect(machine.load(INTERPRETER_KEY)).toBe("/x/python");
    expect(machine.load(OUTLINE_KEY)).toBe(true);
    await persistence.save(stored.settings);
    const written = JSON.parse(file.text ?? "null") as Record<string, unknown>;
    expect(written).not.toHaveProperty("pythonInterpreter");
    expect(written).not.toHaveProperty("outlinePlaced");
    expect(file.text).toBe(SHARED_TEXT);
    const reloaded = await new SettingsPersistence(file, machine).load();
    expect(reloaded.settings.pythonInterpreter).toBe("/x/python");
    expect(reloaded.outlinePlaced).toBe(true);
  });

  it("takes the interpreter of the machine store over the one of the data file", async () => {
    const machine = new MapMachineStore({ [INTERPRETER_KEY]: "/local/python" });
    const persistence = new SettingsPersistence(
      new TextDataFile(legacyText("/data/python", false)),
      machine,
    );
    expect((await persistence.load()).settings.pythonInterpreter).toBe("/local/python");
    expect(machine.load(INTERPRETER_KEY)).toBe("/local/python");
  });

  it("keeps an interpreter emptied on this machine against a legacy data file", async () => {
    const machine = new MapMachineStore({ [INTERPRETER_KEY]: "/x/python" });
    const file = new TextDataFile(SHARED_TEXT);
    const persistence = new SettingsPersistence(file, machine);
    await persistence.save({ ...(await persistence.load()).settings, pythonInterpreter: "" });
    expect(machine.load(INTERPRETER_KEY)).toBe("");
    file.text = legacyText("/data/python", false);
    expect((await persistence.load()).settings.pythonInterpreter).toBe("");
  });

  it("places the outline once per vault and machine, without writing the data file", async () => {
    const file = new TextDataFile(SHARED_TEXT);
    const machine = new MapMachineStore();
    const first = new SettingsPersistence(file, machine);
    expect((await first.load()).outlinePlaced).toBe(false);
    first.recordOutlinePlaced();
    expect(file.text).toBe(SHARED_TEXT);
    expect((await new SettingsPersistence(file, machine).load()).outlinePlaced).toBe(true);
    const otherMachine = new SettingsPersistence(file, new MapMachineStore());
    expect((await otherMachine.load()).outlinePlaced).toBe(false);
  });

  it("reads a malformed machine value as absent, from either store", async () => {
    const machine = new MapMachineStore({ [INTERPRETER_KEY]: 3, [OUTLINE_KEY]: "yes" });
    const file = new TextDataFile(
      JSON.stringify({ ...SETTINGS, pythonInterpreter: "/x/python", outlinePlaced: "yes" }),
    );
    const stored = await new SettingsPersistence(file, machine).load();
    expect(stored.settings.pythonInterpreter).toBe("/x/python");
    expect(stored.outlinePlaced).toBe(false);
    expect(machine.load(INTERPRETER_KEY)).toBe("/x/python");
    expect(machine.load(OUTLINE_KEY)).toBe("yes");
  });

  it("reads defaults from an empty data file and an empty machine store", async () => {
    const stored = await new SettingsPersistence(
      new TextDataFile(null),
      new MapMachineStore(),
    ).load();
    expect(stored).toEqual({ settings: DEFAULT_SETTINGS, dropped: [], outlinePlaced: false });
  });
});
