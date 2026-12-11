/**
 * The cases of the configuration, run against its schema and its projection, and the comparison
 * of a data file of the plugin with a projection.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  CONFIGURATION_SCHEMA_ID,
  ConfigurationError,
  SETTINGS_DEFAULTS,
  SETTINGS_KEYS,
  configurationIssues,
  driftedSettings,
  mergeProjection,
  projectConfiguration,
} from "../src/index.js";

interface Case {
  readonly name: string;
  readonly document: Record<string, unknown>;
  readonly valid: boolean;
  readonly root?: string;
  readonly settings?: Record<string, unknown>;
}

const cases = (
  parse(
    readFileSync(new URL("../../../specs/cases/configuration.yml", import.meta.url), "utf8"),
  ) as { cases: Case[] }
).cases;

describe.each(cases)("the case $name", (item) => {
  it("receives the verdict of the case", () => {
    expect(configurationIssues(item.document).length === 0).toBe(item.valid);
  });

  it.runIf(item.settings !== undefined)("projects onto the settings of the case", () => {
    expect(projectConfiguration(item.document, item.root ?? "")).toEqual(item.settings);
  });
});

describe("the configuration", () => {
  it("is published under its absolute $id", () => {
    expect(CONFIGURATION_SCHEMA_ID).toBe(
      "https://github.com/esther-poniatowski/ekphrasis/specs/schemas/configuration.schema.json",
    );
  });

  it.each(["../outside", "/absolute"])("refuses the root %s outside the vault", (root) => {
    expect(() => projectConfiguration({}, root)).toThrow(ConfigurationError);
  });
});

describe("the data file of the plugin", () => {
  const configuration = {
    _schema: "ekphrasis:configuration@1",
    schema_registry: "specs/schema-registry.yml",
    path_rules: [{ pattern: "records/*.yml", schema: "specs/record.schema.json" }],
    commit_delay: 1000,
  };
  const projected = projectConfiguration(configuration);
  /** The data file that the plugin writes back: its defaults, a machine setting, interface state. */
  const written = {
    ...SETTINGS_DEFAULTS,
    ...projected,
    pythonInterpreter: "/usr/bin/python3",
    outlinePlaced: true,
  };

  it("declares a default for each setting of the projection, and for no other", () => {
    expect(Object.keys(SETTINGS_DEFAULTS).sort()).toEqual(Object.values(SETTINGS_KEYS).sort());
  });

  it("matches the projection when it adds defaults and keys that the projection does not own", () => {
    expect(driftedSettings(written, projected)).toEqual([]);
  });

  it("matches the projection when it omits a setting that the file states at its default", () => {
    const withoutDelay: Record<string, unknown> = { ...written };
    delete withoutDelay["commitDelay"];
    expect(driftedSettings(withoutDelay, projected)).toEqual([]);
  });

  it("matches the projection whatever the order of the keys of an object", () => {
    const reordered = {
      ...written,
      pathRules: [{ schema: "specs/record.schema.json", pattern: "records/*.yml" }],
    };
    expect(driftedSettings(reordered, projected)).toEqual([]);
  });

  it("names a projected setting that it holds with another value", () => {
    expect(driftedSettings({ ...written, schemaRegistry: "other.yml" }, projected)).toEqual([
      "schemaRegistry",
    ]);
  });

  it("names a setting that the file omits and that it holds away from its default", () => {
    expect(driftedSettings({ ...written, customCheckerTimeout: 5000 }, projected)).toEqual([
      "customCheckerTimeout",
    ]);
  });

  it("is merged with the projection of a changed file, its other keys kept", () => {
    const changed = projectConfiguration({ ...configuration, commit_delay: 2000 });
    expect(driftedSettings(written, changed)).toEqual(["commitDelay"]);
    const merged = mergeProjection(written, changed);
    expect(driftedSettings(merged, changed)).toEqual([]);
    expect(merged["commitDelay"]).toBe(2000);
    expect(merged["pythonInterpreter"]).toBe("/usr/bin/python3");
    expect(merged["outlinePlaced"]).toBe(true);
  });

  it("loses, in a merge, each setting of the projection that the file omits", () => {
    const merged = mergeProjection({ ...written, customCheckerTimeout: 5000 }, projected);
    expect(merged).not.toHaveProperty("customCheckerTimeout");
    expect(merged).not.toHaveProperty("bindingKey");
  });
});
