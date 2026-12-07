/**
 * The reader of the configured schema registry, which reads the content of the registry through
 * the reader of Kleisis, `@kleisis/registry`. The tests check what Ekphrasis hands to the binding
 * and to the schema loader: the mappings of each registry that reads, and the reason of each
 * registry that does not, which names the registry path and its defect.
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, RegistryReader } from "../../src/application";
import { MemoryFileSource } from "../support/fixture-vault";

const PATH = "specs/registry.yml";
const URI = "https://example.org/tool/note@1/base.schema.yaml";

function reader(text: string): RegistryReader {
  const files = new MemoryFileSource({ [PATH]: text });
  return new RegistryReader(files, () => ({ ...DEFAULT_SETTINGS, schemaRegistry: PATH }));
}

/** Contracts and resources that the reader hands on, as ordered entries. */
async function mappings(text: string): Promise<{
  readonly schemas: readonly [string, string][];
  readonly resources: readonly [string, string][];
  readonly schemaPaths: readonly string[];
}> {
  const registry = reader(text);
  const state = await registry.read();
  if (state.status !== "read")
    throw new Error(`the registry does not read: ${JSON.stringify(state)}`);
  const mapping = await registry.resources();
  if (mapping.status !== "available") throw new Error("the resources are unavailable");
  return {
    schemas: Object.entries(state.registry.schemas),
    resources: [...mapping.resources],
    schemaPaths: mapping.schemaPaths,
  };
}

describe("registries read before the reader of Kleisis", () => {
  it("reads the current format with its contracts and its resources", async () => {
    const text = [
      "_schema: kleisis:schema-registry@2",
      "schemas:",
      "  'a:b@1': s/b.yaml",
      "exports: []",
      "resources:",
      `  '${URI}': .kleisis/resources/tool/base.schema.yaml`,
      "",
    ].join("\n");

    expect(await mappings(text)).toEqual({
      schemas: [["a:b@1", "s/b.yaml"]],
      resources: [[URI, ".kleisis/resources/tool/base.schema.yaml"]],
      schemaPaths: ["s/b.yaml", ".kleisis/resources/tool/base.schema.yaml"],
    });
  });

  it("reads the current format without exports and resources as mapping no URI", async () => {
    const text = "_schema: kleisis:schema-registry@2\nschemas:\n  'a:b@1': s/b.yaml\n";

    expect(await mappings(text)).toEqual({
      schemas: [["a:b@1", "s/b.yaml"]],
      resources: [],
      schemaPaths: ["s/b.yaml"],
    });
  });

  it("reads the legacy marker 1, which maps contracts only", async () => {
    const text = "schema_version: 1\nschemas:\n  'a:b@1': s/b.yaml\n  'a:c@2': s/c.yaml\n";

    expect(await mappings(text)).toEqual({
      schemas: [
        ["a:b@1", "s/b.yaml"],
        ["a:c@2", "s/c.yaml"],
      ],
      resources: [],
      schemaPaths: ["s/b.yaml", "s/c.yaml"],
    });
  });

  it("reads the legacy marker 2, keying resources by absolute URIs written exactly", async () => {
    const text = [
      "schema_version: 2",
      "schemas: {}",
      "resources:",
      `  '${URI}': .schema-resources/tool/base.schema.yaml`,
      "",
    ].join("\n");
    const read = await mappings(text);

    expect(read.resources).toEqual([[URI, ".schema-resources/tool/base.schema.yaml"]]);
    expect(new Map(read.resources).get(`${URI}#`)).toBeUndefined();
  });

  it("reads the legacy marker 2 without resources as mapping no URI", async () => {
    expect(await mappings("schema_version: 2\nschemas: {}\n")).toEqual({
      schemas: [],
      resources: [],
      schemaPaths: [],
    });
  });
});

describe("registries that declare keywords", () => {
  it("reads a generated registry with exports, resources and keywords", async () => {
    const text = [
      "_schema: kleisis:schema-registry@2",
      "schemas:",
      "  tool:record@1: .schema-resources/tool/record.schema.yml",
      "  vault:note@2: schemas/note.schema.yml",
      "exports:",
      "  - vault:note@2",
      "resources:",
      "  https://example.org/tool/record.schema.yml: .schema-resources/tool/record.schema.yml",
      "keywords:",
      "  x-note-role: The role of a note in the graph of the vault.",
      "",
    ].join("\n");

    expect(await mappings(text)).toEqual({
      schemas: [
        ["tool:record@1", ".schema-resources/tool/record.schema.yml"],
        ["vault:note@2", "schemas/note.schema.yml"],
      ],
      resources: [
        ["https://example.org/tool/record.schema.yml", ".schema-resources/tool/record.schema.yml"],
      ],
      schemaPaths: [
        ".schema-resources/tool/record.schema.yml",
        "schemas/note.schema.yml",
        ".schema-resources/tool/record.schema.yml",
      ],
    });
  });
});

describe("malformed registries", () => {
  it.each<[string, string, string]>([
    ["no YAML", "schemas: [\n", `cannot read the registry \`${PATH}\`: `],
    [
      "an unsupported version",
      "schema_version: 3\nschemas: {}\n",
      `the registry \`${PATH}\` declares an unsupported schema_version 3`,
    ],
    [
      "an unknown field",
      "_schema: kleisis:schema-registry@2\nschemas: {}\nextra: 1\n",
      `the registry \`${PATH}\` contains unknown fields: extra`,
    ],
    [
      "a path that leaves the repository",
      "_schema: kleisis:schema-registry@2\nschemas:\n  'a:b@1': ../b.yaml\n",
      `the registry \`${PATH}\`: schemas["a:b@1"] must stay inside the repository`,
    ],
    [
      "a key that is no contract identifier",
      "_schema: kleisis:schema-registry@2\nschemas:\n  note: s/note.yaml\n",
      `the registry \`${PATH}\` schemas holds "note", which is no contract identifier`,
    ],
  ])("names the registry path and the defect of %s", async (_, text, reason) => {
    const state = await reader(text).read();

    expect(state).toMatchObject({ status: "invalid", defect: "format", path: PATH });
    if (state.status === "invalid") expect(state.reason).toContain(reason);
  });

  it("hands the reason to the schema loader with the registry path", async () => {
    const mapping = await reader("schema_version: 3\nschemas: {}\n").resources();

    expect(mapping).toMatchObject({ status: "unavailable", registryPath: PATH });
    if (mapping.status === "unavailable") expect(mapping.reason).toContain(`\`${PATH}\``);
  });
});
