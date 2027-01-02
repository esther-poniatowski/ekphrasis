import { describe, expect, it } from "vitest";
import {
  CONTRACT_MISMATCH,
  DEFAULT_SETTINGS,
  DUPLICATE_IDENTIFIER,
  INVALID_BINDING,
  INVALID_IDENTIFIER,
  INVALID_RECORD_REGISTRY,
  MISSING_IDENTIFIER,
  RecordIndexService,
  RegistryReader,
  UNREADABLE_RECORD,
  type EkphrasisSettings,
  type FileSource,
} from "../../src/application";
import {
  INVALID_IDENTIFIER_DECLARATION,
  INVALID_UNITS_DECLARATION,
  UNKNOWN_UNIT_REFERENCE,
  UNREADABLE_SCHEMA,
} from "@anagraphe/read";
import { FileSchemaLoader, YamlDocumentParser } from "../../src/infrastructure";
import { MemoryFileSource } from "../support/fixture-vault";

const RECORD_SCHEMA = [
  "type: object",
  "x-identifier: id",
  "properties:",
  "  id: { type: string }",
  "",
].join("\n");

const NESTED_SCHEMA = [
  "type: object",
  "x-identifier: identity.id",
  "properties:",
  "  identity:",
  "    type: object",
  "    properties:",
  "      id: { type: string }",
  "",
].join("\n");

/** Schema of a record whose steps are its units, each identified by its key `id`. */
const STEPS_SCHEMA = [
  "type: object",
  "x-identifier: id",
  "properties:",
  "  id: { type: string }",
  "  steps:",
  "    type: array",
  "    items:",
  "      type: object",
  "      x-identifier: id",
  "      properties:",
  "        id: { type: string }",
  "",
].join("\n");

const MODELINE = (schema: string): string => `# yaml-language-server: $schema=${schema}\n`;

/** Index over the files of `vault`, a mutable map of vault paths to texts, in the vault `lab`. */
function service(
  vault: Record<string, string>,
  settings: () => EkphrasisSettings = () => DEFAULT_SETTINGS,
  files: FileSource = new MemoryFileSource(vault),
): RecordIndexService {
  const parser = new YamlDocumentParser();
  const loader = new FileSchemaLoader(files, new RegistryReader(files, settings));
  return new RecordIndexService(parser, files, loader, settings, () => "lab");
}

/** Path of the record that `id` names in `index`, or the status of its resolution. */
function pathOf(index: RecordIndexService, id: string): string {
  const resolution = index.resolve({ id });
  return resolution?.status === "resolved" ? resolution.path : (resolution?.status ?? "null");
}

describe("RecordIndexService", () => {
  it("limits the named contracts to their permitted records before searching", async () => {
    const files = {
      "schemas.yml":
        "schema_version: 1\nschemas:\n  'ex:first@1': steps.schema.yaml\n  'ex:other@1': other.schema.yaml\n",
      "steps.schema.yaml": STEPS_SCHEMA.replace(
        "properties:",
        "properties:\n  _schema: {const: 'ex:first@1'}",
      ),
      "other.schema.yaml": STEPS_SCHEMA.replace(
        "properties:",
        "properties:\n  _schema: {const: 'ex:other@1'}",
      ),
      "anagraphe.yml": "repository: {id: lab}\n",
      "a.yml": "_schema: ex:first@1\nid: item.a\nsteps: [{id: same}]\n",
      "b.yml": "_schema: ex:first@1\nid: item.b\nsteps: [{id: same}]\n",
      "c.yml": "_schema: ex:other@1\nid: item.c\nsteps: [{id: same}]\n",
    };
    const index = service(files, () => ({ ...DEFAULT_SETTINGS, schemaRegistry: "schemas.yml" }));
    await index.rebuild(["a.yml", "b.yml", "c.yml"]);
    const scope = { contracts: ["ex:first@1"], records: ["item.a"] };
    expect(index.targetChoices(["ex:first@1", "ex:other@1"], "open.yml", [scope])?.targets).toEqual(
      [
        { id: "item.a", unit: "same" },
        { id: "item.c", unit: "same" },
      ],
    );
    expect(
      index.targetChoices(["ex:first@1"], "open.yml", [{ ...scope, repository: "lab" }])?.targets,
    ).toEqual([{ id: "item.a", unit: "same" }]);
    expect(
      index.targetChoices(["ex:first@1"], "open.yml", [{ ...scope, repository: "other" }])?.targets,
    ).toEqual([]);
    expect(index.targetChoices([], "open.yml")?.repository).toBe("lab");
    const exact = { ...scope, contracts: [], targets: [{ id: "item.a", unit: "same" }] };
    for (const repository of ["lab", "other"]) {
      const explicit = { ...exact, targets: [{ id: "item.a", unit: "same", repository }] };
      expect(index.targetChoices([], "open.yml", [explicit])?.targets).toEqual(
        repository === "lab" ? exact.targets : [],
      );
    }
    expect(index.targetChoices([], "open.yml", [exact])?.targets).toEqual(exact.targets);
    expect(
      index.targetChoices([], "open.yml", [{ ...exact, targets: [{ id: "item.a" }] }])?.targets,
    ).toEqual([{ id: "item.a" }]);
    expect(index.targetChoices([], "open.yml", [{ ...exact, targets: [] }])?.targets).toEqual([]);
    expect(
      index.targetChoices(["ex:first@1"], "open.yml", [{ ...scope, records: [] }])?.targets,
    ).toEqual([]);
  });

  it("indexes the identifier at the field that the bound schema declares", async () => {
    const vault = {
      "s/record.schema.yaml": RECORD_SCHEMA,
      "s/unit.schema.yaml": NESTED_SCHEMA,
      "q/a.yml": `${MODELINE("../s/record.schema.yaml")}id: item.a\n`,
      "p/b.yml": `${MODELINE("../s/unit.schema.yaml")}identity:\n  id: unit-b\nid: other\n`,
    };
    const index = service(vault);
    await index.rebuild(["q/a.yml", "p/b.yml"]);

    expect(pathOf(index, "item.a")).toBe("q/a.yml");
    expect(pathOf(index, "unit-b")).toBe("p/b.yml");
    expect(pathOf(index, "other")).toBe("unknown");
  });

  it("reads the default identifier of an unbound document and of a note", async () => {
    const vault = {
      "unbound.yml": "id: item.unbound\n",
      "nested.yml": "metadata:\n  id: item.nested\n",
      "notes/n.md": "---\nid: note-n\n---\nText.\n",
    };
    const index = service(vault);
    await index.rebuild(Object.keys(vault));

    expect(pathOf(index, "item.unbound")).toBe("unbound.yml");
    expect(pathOf(index, "item.nested")).toBe("nested.yml");
    expect(pathOf(index, "note-n")).toBe("notes/n.md");
    expect(index.identifierOf("notes/n.md")).toBe("note-n");
  });

  it("leaves out a file that the setting *Excluded paths* matches", async () => {
    const vault = { "templates/t.yml": "id: item.template\n", "a.yml": "id: item.a\n" };
    const settings = () => ({ ...DEFAULT_SETTINGS, excludedPaths: ["templates/**"] });
    const index = service(vault, settings);
    await index.rebuild(Object.keys(vault));
    await index.indexFile("templates/t.yml");

    expect(pathOf(index, "item.template")).toBe("unknown");
    expect(pathOf(index, "item.a")).toBe("a.yml");
  });

  it("binds a file without modeline through the path rules of the current settings", async () => {
    const vault = { "record.schema.yaml": NESTED_SCHEMA, "q/a.yml": "identity: { id: item.a }\n" };
    let settings = DEFAULT_SETTINGS;
    const index = service(vault, () => settings);
    await index.rebuild(["q/a.yml"]);
    expect(pathOf(index, "item.a")).toBe("unknown");

    settings = { ...settings, pathRules: [{ pattern: "q/*.yml", schema: "record.schema.yaml" }] };
    await index.rebuild(["q/a.yml"]);
    expect(pathOf(index, "item.a")).toBe("q/a.yml");
  });

  it("reports an identifier held by two records as a duplicate", async () => {
    const vault = {
      "record.schema.yaml": RECORD_SCHEMA,
      "unit.schema.yaml": NESTED_SCHEMA,
      "a.yml": `${MODELINE("record.schema.yaml")}id: core\n`,
      "b.yml": `${MODELINE("unit.schema.yaml")}identity: { id: core }\n`,
    };
    const index = service(vault);
    await index.rebuild(["b.yml", "a.yml"]);
    expect(index.resolve({ id: "core" })).toEqual({
      status: "duplicate",
      identifier: "core",
      paths: ["a.yml", "b.yml"],
    });
    expect(await index.indexProblems()).toEqual([
      {
        kind: DUPLICATE_IDENTIFIER,
        path: "a.yml",
        schema: null,
        pointer: "/id",
        message:
          "The identifier `core` of the record `a.yml`, at `/id`, is also held by `b.yml`, so a " +
          "link by identifier opens none of these records.",
      },
      {
        kind: DUPLICATE_IDENTIFIER,
        path: "b.yml",
        schema: null,
        pointer: "/identity/id",
        message:
          "The identifier `core` of the record `b.yml`, at `/identity/id`, is also held by " +
          "`a.yml`, so a link by identifier opens none of these records.",
      },
    ]);

    vault["b.yml"] = `${MODELINE("unit.schema.yaml")}identity: { id: core-b }\n`;
    await index.indexFile("b.yml");
    expect(await index.indexProblems()).toEqual([]);
  });

  it("follows the creation, change, rename and deletion of a file", async () => {
    const vault: Record<string, string> = {
      "record.schema.yaml": NESTED_SCHEMA,
    };
    const index = service(vault, () => ({
      ...DEFAULT_SETTINGS,
      pathRules: [{ pattern: "records/**", schema: "record.schema.yaml" }],
    }));
    await index.rebuild([]);

    vault["records/a.yml"] = "identity: { id: item.a }\n";
    await index.indexFile("records/a.yml");
    expect(pathOf(index, "item.a")).toBe("records/a.yml");

    vault["records/a.yml"] = "identity: { id: item.renamed }\n";
    await index.indexFile("records/a.yml");
    expect(pathOf(index, "item.a")).toBe("unknown");
    expect(index.identifierOf("records/a.yml")).toBe("item.renamed");

    // A rename out of the folder of the path rule leaves the file unbound, without `id`.
    vault["archive/a.yml"] = vault["records/a.yml"] ?? "";
    delete vault["records/a.yml"];
    await index.renameFile("records/a.yml", "archive/a.yml");
    expect(pathOf(index, "item.renamed")).toBe("unknown");

    vault["records/b.yml"] = vault["archive/a.yml"] ?? "";
    delete vault["archive/a.yml"];
    await index.renameFile("archive/a.yml", "records/b.yml");
    expect(pathOf(index, "item.renamed")).toBe("records/b.yml");

    delete vault["records/b.yml"];
    index.removeFile("records/b.yml");
    expect(pathOf(index, "item.renamed")).toBe("unknown");
  });

  it("indexes again the records bound to a schema when one of its files changes", async () => {
    const vault: Record<string, string> = {
      "record.schema.yaml": "type: object\nproperties:\n  key: { $ref: common.schema.yaml }\n",
      "common.schema.yaml": "type: string\n",
      "a.yml": `${MODELINE("record.schema.yaml")}key: item.a\n`,
    };
    const index = service(vault);
    await index.rebuild(["a.yml"]);
    expect(index.identifierOf("a.yml")).toBeNull();

    vault["record.schema.yaml"] = `x-identifier: key\n${vault["record.schema.yaml"] ?? ""}`;
    await index.dependencyChanged("record.schema.yaml");
    expect(index.identifierOf("a.yml")).toBe("item.a");
  });

  it("reads a record bound by `_schema` as unbound when its schema declares another constant", async () => {
    const vault: Record<string, string> = {
      "schemas.yml": "schema_version: 1\nschemas:\n  'vault:record@1': record.schema.yaml\n",
      "record.schema.yaml": [
        "type: object",
        "x-identifier: key",
        "properties:",
        "  _schema: { const: 'vault:other@1' }",
        "  key: { type: string }",
        "",
      ].join("\n"),
      "a.yml": "_schema: vault:record@1\nkey: item.a\n",
    };
    const settings = () => ({ ...DEFAULT_SETTINGS, schemaRegistry: "schemas.yml" });
    const index = service(vault, settings);
    await index.rebuild(["a.yml"]);
    expect(index.identifierOf("a.yml")).toBeNull();

    vault["record.schema.yaml"] = (vault["record.schema.yaml"] ?? "").replace(
      "vault:other@1",
      "vault:record@1",
    );
    await index.dependencyChanged("record.schema.yaml");
    expect(index.identifierOf("a.yml")).toBe("item.a");
  });

  it("reports a record bound by `_schema` whose schema declares another constant", async () => {
    const vault: Record<string, string> = {
      "schemas.yml": "schema_version: 1\nschemas:\n  'vault:record@1': record.schema.yaml\n",
      "record.schema.yaml": [
        "type: object",
        "properties:",
        "  _schema: { const: 'vault:other@1' }",
        "",
      ].join("\n"),
      "a.yml": "_schema: vault:record@1\nid: item.a\n",
    };
    const settings = () => ({ ...DEFAULT_SETTINGS, schemaRegistry: "schemas.yml" });
    const index = service(vault, settings);
    await index.rebuild(["a.yml"]);

    const problem = {
      kind: CONTRACT_MISMATCH,
      path: "a.yml",
      schema: "record.schema.yaml",
      pointer: "",
      message:
        "The index reads the record `a.yml` as unbound, and takes its identifier from the " +
        "default key `id`, since the record names the contract `vault:record@1` under " +
        "`_schema`, while its schema `record.schema.yaml` declares the constant " +
        "`vault:other@1` there.",
    };
    expect(await index.indexProblems()).toEqual([problem]);
    expect(await index.newIndexProblems()).toEqual([problem]);
    expect(await index.newIndexProblems()).toEqual([]);

    vault["record.schema.yaml"] = "type: object\n";
    await index.dependencyChanged("record.schema.yaml");
    expect((await index.indexProblems())[0]?.message).toContain("declares no constant there.");
    expect(await index.newIndexProblems()).toEqual([]);

    vault["record.schema.yaml"] =
      "type: object\nproperties:\n  _schema: { const: 'vault:record@1' }\n";
    await index.dependencyChanged("record.schema.yaml");
    expect(await index.indexProblems()).toEqual([]);

    index.removeFile("a.yml");
    vault["a.yml"] = "_schema: vault:record@1\n";
    vault["record.schema.yaml"] = "type: object\n";
    await index.dependencyChanged("record.schema.yaml");
    expect(await index.indexProblems()).toEqual([]);
  });

  it("reports a record whose schema cannot be read, by its modeline or by `_schema`", async () => {
    const vault: Record<string, string> = {
      "schemas.yml": "schema_version: 1\nschemas:\n  'vault:record@1': broken.schema.yaml\n",
      "broken.schema.yaml": "type: [object\n",
      "a.yml": `${MODELINE("missing.schema.yaml")}id: item.a\n`,
      "b.yml": "_schema: vault:record@1\nid: item.b\n",
    };
    const settings = () => ({ ...DEFAULT_SETTINGS, schemaRegistry: "schemas.yml" });
    const index = service(vault, settings);
    await index.rebuild(["a.yml", "b.yml"]);

    expect(index.identifierOf("a.yml")).toBe("item.a");
    expect(index.identifierOf("b.yml")).toBe("item.b");
    const problems = await index.indexProblems();
    expect(problems.map(({ kind, path, schema }) => ({ kind, path, schema }))).toEqual([
      { kind: UNREADABLE_SCHEMA, path: "a.yml", schema: "missing.schema.yaml" },
      { kind: UNREADABLE_SCHEMA, path: "b.yml", schema: "broken.schema.yaml" },
    ]);
    expect(problems[0]?.message).toMatch(
      /^The index reads the record `a\.yml` without its schema, and takes its identifier from the default key `id`, since the schema missing\.schema\.yaml cannot be read: .+[^.]\.$/u,
    );
    expect(problems[1]?.message).toContain(
      "The index reads the record `b.yml` without its schema, and takes its identifier from the default key `id`, since the schema broken.schema.yaml cannot be read: ",
    );

    vault["missing.schema.yaml"] = RECORD_SCHEMA;
    await index.dependencyChanged("missing.schema.yaml");
    expect((await index.indexProblems()).map(({ path }) => path)).toEqual(["b.yml"]);
  });

  it("reports a record whose binding does not resolve, with the cause", async () => {
    const vault: Record<string, string> = {
      "schemas.yml": "schema_version: 1\nschemas:\n  'vault:record@1': record.schema.yaml\n",
      "record.schema.yaml": "type: object\n",
      "malformed.yml": "_schema: Vault:Record@1\nid: item.a\n",
      "major.yml": "_schema: vault:record@2\nid: item.b\n",
    };
    const settings = () => ({ ...DEFAULT_SETTINGS, schemaRegistry: "schemas.yml" });
    const index = service(vault, settings);
    await index.rebuild(["malformed.yml", "major.yml"]);

    expect(index.identifierOf("malformed.yml")).toBe("item.a");
    const problems = await index.indexProblems();
    expect(problems.map(({ kind, path, schema }) => ({ kind, path, schema }))).toEqual([
      { kind: INVALID_BINDING, path: "major.yml", schema: null },
      { kind: INVALID_BINDING, path: "malformed.yml", schema: null },
    ]);
    expect(problems[0]?.message).toBe(
      "The index reads the record `major.yml` as unbound, and takes its identifier from the " +
        "default key `id`, since its binding `vault:record@2` does not resolve: the schema " +
        "identifier is absent from the registry, which holds another major of `vault:record`.",
    );
    expect(problems[1]?.message).toMatch(
      /^The index reads the record `malformed\.yml` as unbound, .+ since its binding `Vault:Record@1` does not resolve: .+\.$/u,
    );

    vault["schemas.yml"] = "schemas: [\n";
    await index.dependencyChanged("schemas.yml");
    const unreadable = await index.indexProblems();
    expect(unreadable.map(({ path }) => path)).toEqual(["major.yml", "malformed.yml"]);
    expect(unreadable[0]?.message).toContain(
      "since its binding `vault:record@2` does not resolve: ",
    );
    expect(unreadable[0]?.message).toContain("schemas.yml");
  });

  it("reports the defects of the identifiers and the units of a record that the index records", async () => {
    const schema = [
      STEPS_SCHEMA.trimEnd(),
      "  start:",
      "    type: string",
      "    x-units: [steps]",
      "",
    ].join("\n");
    const vault: Record<string, string> = {
      "steps.schema.yaml": schema,
      "missing.yml": `${MODELINE("steps.schema.yaml")}steps: []\n`,
      "invalid.yml": "id: Not An Id\n",
      "conflict.yml": "id: item.c\nmetadata:\n  id: item.d\n",
      "units.yml": `${MODELINE("steps.schema.yaml")}id: item.u\nsteps:\n  - id: Bad Step\nstart: step-9\n`,
      "plain.yml": "title: no identifier\n",
    };
    const index = service(vault);
    await index.rebuild(Object.keys(vault));
    const problems = await index.indexProblems();
    expect(problems.map(({ kind, path, pointer }) => [kind, path, pointer])).toEqual([
      [INVALID_IDENTIFIER, "conflict.yml", "/metadata/id"],
      [INVALID_IDENTIFIER, "invalid.yml", "/id"],
      [MISSING_IDENTIFIER, "missing.yml", "/id"],
      [INVALID_IDENTIFIER, "units.yml", "/steps/0/id"],
      [UNKNOWN_UNIT_REFERENCE, "units.yml", "/start"],
    ]);
    expect(problems.map(({ message }) => message)).toEqual([
      "The record `conflict.yml` holds the identifier `item.d` at `/metadata/id`, and the " +
        "identifier `item.c` at `/id`, its first key path holding `id`.",
      "The identifier `Not An Id` of the record `invalid.yml`, at `/id`, lies outside the " +
        "pattern of record-id, so no link by identifier reaches it.",
      "The record `missing.yml` leaves empty its identifier at `/id`, which its schema " +
        "declares, so no link by identifier reaches it.",
      "The unit identifier `Bad Step` of the record `units.yml`, at `/steps/0/id`, lies " +
        "outside the pattern of unit-id.",
      "The value `step-9` of the record `units.yml`, at `/start`, names no unit that its field " +
        "admits.",
    ]);

    vault["invalid.yml"] = "id: item.valid\n";
    await index.indexFile("invalid.yml");
    expect((await index.indexProblems()).map(({ path }) => path)).not.toContain("invalid.yml");
    index.removeFile("units.yml");
    expect((await index.indexProblems()).map(({ path }) => path)).not.toContain("units.yml");
  });

  it("reports a record whose document or frontmatter cannot be parsed, with the parse error", async () => {
    const vault: Record<string, string> = {
      "a.yml": "id: [\n  b: c\n",
      "n.md": "---\nid: note-n\nbody\n",
      "ok.yml": "id: item.ok\n",
    };
    const index = service(vault);
    await index.rebuild(Object.keys(vault));
    expect(await index.indexProblems()).toEqual([
      {
        kind: UNREADABLE_RECORD,
        path: "a.yml",
        schema: null,
        pointer: "",
        message:
          "The index cannot read the record `a.yml`, since the document cannot be parsed: Flow " +
          "sequence in block collection must be sufficiently indented and end with a ] at line " +
          "3, column 1, so no link by identifier reaches it.",
      },
      {
        kind: UNREADABLE_RECORD,
        path: "n.md",
        schema: null,
        pointer: "",
        message:
          "The index cannot read the record `n.md`, since the frontmatter opens on --- and never " +
          "closes, so no link by identifier reaches it.",
      },
    ]);

    vault["a.yml"] = "id: item.a\n";
    await index.indexFile("a.yml");
    expect((await index.indexProblems()).map(({ path }) => path)).toEqual(["n.md"]);
  });

  it.each(["messages", "exchanges"])("resolves moves nested in %s", async (collection) => {
    const vault = {
      "nested.schema.yaml": `
type: object
properties:
  ${collection}:
    type: array
    items:
      type: object
      properties:
        moves:
          type: array
          items:
            type: object
            x-identifier: id
            properties:
              id: {type: string}
              refers-to:
                type: array
                items: {type: string}
                x-units: ["${collection}[*].moves"]
`,
      "record.yml": `${MODELINE("nested.schema.yaml")}
id: item.a
${collection}:
  - moves: [{id: first}]
  - moves: [{id: second}, {id: reply, refers-to: [second, missing]}]
`,
    };
    const index = service(vault);
    await index.rebuild(Object.keys(vault));
    expect(await index.indexProblems()).toMatchObject([
      {
        kind: UNKNOWN_UNIT_REFERENCE,
        pointer: `/${collection}/1/moves/1/refers-to/1`,
      },
    ]);
  });

  it("reports each other defect of a schema once, with the records that follow it", async () => {
    const vault: Record<string, string> = {
      "s/a.schema.yaml": [
        "type: object",
        "x-identifier: 3",
        "properties:",
        "  sub: { $ref: 'b.schema.yaml#/$defs/part' }",
        "",
      ].join("\n"),
      "s/b.schema.yaml": "$defs:\n  part:\n    type: object\n    x-units: 5\n",
      "r.yml": `${MODELINE("s/a.schema.yaml")}id: item.r\n`,
      "q.yml": `${MODELINE("s/a.schema.yaml")}id: item.q\n`,
    };
    const index = service(vault);
    await index.rebuild(Object.keys(vault));
    expect(await index.indexProblems()).toEqual([
      {
        kind: INVALID_IDENTIFIER_DECLARATION,
        path: "s/a.schema.yaml",
        schema: "s/a.schema.yaml",
        pointer: "/x-identifier",
        message:
          "The schema `s/a.schema.yaml` holds a defect at `/x-identifier`: x-identifier 3 is not " +
          "a dotted path of property names, such as about.id. The records `q.yml`, `r.yml` " +
          "follow it.",
      },
      {
        kind: INVALID_UNITS_DECLARATION,
        path: "s/b.schema.yaml",
        schema: "s/b.schema.yaml",
        pointer: "/$defs/part/x-units",
        message:
          "The schema `s/b.schema.yaml` holds a defect at `/$defs/part/x-units`: x-units must be " +
          "a non-empty list of field paths, not 5. The records `q.yml`, `r.yml` follow it.",
      },
    ]);

    vault["q.yml"] = "id: item.q\n";
    await index.indexFile("q.yml");
    expect((await index.indexProblems())[1]?.message).toContain("The record `r.yml` follows it.");
  });

  it("records only the latest indexing of a file that changes while it is read", async () => {
    const vault: Record<string, string> = {
      "record.schema.yaml": RECORD_SCHEMA,
      "a.yml": `${MODELINE("record.schema.yaml")}id: item.first\n`,
    };
    const release: (() => void)[] = [];
    // The first read of the record waits until the second indexing has completed.
    const files: FileSource = {
      read: async (path) => {
        const text = vault[path] ?? null;
        if (path === "a.yml" && release.length === 0) {
          await new Promise<void>((resolve) => release.push(resolve));
        }
        return text;
      },
    };
    const index = service(vault, () => DEFAULT_SETTINGS, files);
    const first = index.indexFile("a.yml");
    vault["a.yml"] = `${MODELINE("record.schema.yaml")}id: item.second\n`;
    await index.indexFile("a.yml");
    release[0]?.();
    await first;
    expect(index.identifierOf("a.yml")).toBe("item.second");
  });
});

describe("destinations of logical targets", () => {
  const vault = (): Record<string, string> => ({
    "anagraphe.yml": "repository: {id: lab, retired: [old-lab]}\nrecords: {}\n",
    ".record-registry.yml": [
      "_schema: anagraphe:record-registry@1",
      "repository: lab",
      "records:",
      "  item.a: {path: q/a.yml, format: yaml}",
      "  note-n: {path: notes/n.md, format: markdown}",
      "retired:",
      "  item.old: {date: 2026-11-01, replaced_by: item.a}",
      "",
    ].join("\n"),
    "steps.schema.yaml": STEPS_SCHEMA,
    "q/a.yml": `${MODELINE("../steps.schema.yaml")}id: item.a\nsteps:\n  - id: step-1\n  - id: step-2\n`,
    "notes/n.md": "---\nid: note-n\n---\nA definition. ^definition\n",
  });
  const PATHS = ["q/a.yml", "notes/n.md"];
  const settings = () => ({ ...DEFAULT_SETTINGS, anagrapheConfiguration: "anagraphe.yml" });

  it("answers no destination before the first build, then the file of the record", async () => {
    const index = service(vault(), settings);
    expect(index.destination({ id: "item.a" })).toBeNull();
    await index.rebuild(PATHS);
    expect(index.destination({ id: "item.a" })).toEqual({
      status: "found",
      path: "q/a.yml",
      subpath: "",
    });
    expect(index.destination({ repository: "lab", id: "item.a" })).toEqual({
      status: "found",
      path: "q/a.yml",
      subpath: "",
    });
  });

  it("opens the record at its unit: an item of a YAML record, or a block of a note", async () => {
    const index = service(vault(), settings);
    await index.rebuild(PATHS);
    expect(index.destination({ id: "item.a", unit: "step-2" })).toEqual({
      status: "found",
      path: "q/a.yml",
      subpath: "#steps[1]",
    });
    expect(index.destination({ id: "note-n", unit: "definition" })).toEqual({
      status: "found",
      path: "notes/n.md",
      subpath: "#^definition",
    });
    expect(index.destination({ id: "item.a", unit: "step-9" })).toEqual({
      status: "unknown-unit",
      path: "q/a.yml",
      unit: "step-9",
    });
  });

  it("reports the collection and kind of a resolved unit from a bound record", async () => {
    const index = service(
      {
        "schemas.yml": "schema_version: 1\nschemas:\n  'vault:record@1': steps.schema.yaml\n",
        "steps.schema.yaml": STEPS_SCHEMA.replace(
          "properties:",
          "properties:\n  _schema: {const: 'vault:record@1'}",
        ),
        "unit.yml":
          "_schema: vault:record@1\nid: item.a\nsteps: [{id: step-1, kind: observation}]\n",
      },
      () => ({ ...DEFAULT_SETTINGS, schemaRegistry: "schemas.yml" }),
    );
    await index.rebuild(["unit.yml"]);
    expect(index.destination({ id: "item.a", unit: "step-1" })).toMatchObject({
      status: "found",
      subpath: "#steps[0]",
      unit: { collection: "steps", fields: { id: "step-1", kind: "observation" } },
    });
  });

  it("reports a target into another repository as unverified", async () => {
    const index = service(vault(), settings);
    await index.rebuild(PATHS);
    expect(index.destination({ repository: "elsewhere", id: "item.a" })).toEqual({
      status: "unverified",
      repository: "elsewhere",
    });
    expect(index.destination({ repository: "old-lab", id: "item.a" })).toEqual({
      status: "unverified",
      repository: "old-lab",
    });
  });

  it("follows a retired identifier of the record registry to its successor", async () => {
    const index = service(vault(), settings);
    await index.rebuild(PATHS);
    expect(index.destination({ id: "item.old", unit: "step-1" })).toEqual({
      status: "found",
      path: "q/a.yml",
      subpath: "#steps[0]",
    });
    expect(index.destination({ id: "item.c" })).toEqual({
      status: "unknown",
      identifier: "item.c",
    });
  });

  it("reports an invalid record registry, and names it as the cause of an unknown target", async () => {
    const files = { ...vault(), ".record-registry.yml": "repository: lab\nrecords: 3\n" };
    const index = service(files, settings);
    await index.rebuild(PATHS);
    const cause =
      "the record registry `.record-registry.yml` is invalid, so the index follows no retired " +
      "identifier";
    expect(await index.indexProblems()).toEqual([
      {
        kind: INVALID_RECORD_REGISTRY,
        path: ".record-registry.yml",
        schema: null,
        pointer: "",
        message:
          "The record registry `.record-registry.yml` is invalid, so the index follows no retired " +
          "identifier: the registry violates anagraphe:record-registry@1: must have required " +
          "property '_schema'; at `/records`, the registry violates " +
          "anagraphe:record-registry@1: must be object.",
      },
    ]);
    expect(index.registryDefect()).toBe(cause);
    expect(index.destination({ id: "item.old" })).toEqual({
      status: "unknown",
      identifier: "item.old",
      cause,
    });

    files[".record-registry.yml"] = vault()[".record-registry.yml"] ?? "";
    await index.indexFile(".record-registry.yml");
    expect(await index.indexProblems()).toEqual([]);
    expect(index.registryDefect()).toBeNull();
    expect(index.destination({ id: "item.old" })?.status).toBe("found");
  });

  it("reads a registry that the host leaves out of its file index", async () => {
    const all = vault();
    // As in Obsidian, the ordinary read misses each hidden file.
    const files: FileSource = {
      read: (path) => Promise.resolve(path.startsWith(".") ? null : (all[path] ?? null)),
      readDeclared: (path) => Promise.resolve(all[path] ?? null),
    };
    const index = service(all, settings, files);
    await index.rebuild(PATHS);
    expect(index.registryPath).toBe(".record-registry.yml");
    expect(index.configurationProblem).toBeNull();
    expect(index.destination({ id: "item.old" })?.status).toBe("found");

    all[".record-registry.yml"] = (all[".record-registry.yml"] ?? "").replace(
      "item.old:",
      "item.older:",
    );
    await index.indexFile(".record-registry.yml");
    expect(index.destination({ id: "item.old" })?.status).toBe("unknown");
    expect(index.destination({ id: "item.older" })?.status).toBe("found");
  });

  it("reports a registry at the former default, and reads it once renamed", async () => {
    const { ".record-registry.yml": registry = "", ...others } = vault();
    const files: Record<string, string> = { ...others, "record-registry.yml": registry };
    const index = service(files, settings);
    await index.rebuild(PATHS);
    expect(index.configurationProblem).toBe(
      "the configuration `anagraphe.yml`: records declares no path, and the default registry is " +
        "`.record-registry.yml`: rename `record-registry.yml` to `.record-registry.yml`, or " +
        "declare `records: {path: record-registry.yml}`",
    );

    files[".record-registry.yml"] = registry;
    await index.indexFile(".record-registry.yml");
    expect(index.destination({ id: "item.old" })?.status).toBe("found");
    await index.rebuild(PATHS);
    expect(index.configurationProblem).toBeNull();
  });

  it("reads the registry at the path that the section records declares", async () => {
    const { ".record-registry.yml": registry = "", ...others } = vault();
    const files = {
      ...others,
      "anagraphe.yml": "repository: {id: lab}\nrecords: {path: record-registry.yml}\n",
      "record-registry.yml": registry,
    };
    const index = service(files, settings);
    await index.rebuild(PATHS);
    expect(index.configurationProblem).toBeNull();
    expect(index.destination({ id: "item.old" })?.status).toBe("found");
  });

  it("derives the identity of the vault from its folder without a configuration", async () => {
    const index = service(vault());
    await index.rebuild(PATHS);
    expect(index.destination({ repository: "lab", id: "item.old" })).toEqual({
      status: "unknown",
      identifier: "item.old",
    });
    expect(index.configurationProblem).toBeNull();
  });

  it("reports a configuration that cannot be read whole", async () => {
    const files = { ...vault(), "anagraphe.yml": "repository: {id: Not An Id}\n" };
    const index = service(files, settings);
    await index.rebuild(PATHS);
    expect(index.configurationProblem).toBe(
      "the configuration `anagraphe.yml`: repository.id: Not An Id lies outside the pattern of repository-id",
    );
    expect(index.destination({ repository: "lab", id: "item.a" })?.status).toBe("found");
  });

  it.each([
    ["records: registry.yml\n", "records must be a mapping"],
    ["records: {path: 3}\n", "records.path must be a non-empty path inside the vault"],
    [
      "records: {path: ../registry.yml}\n",
      "records.path must be a non-empty path inside the vault",
    ],
  ])("reports a section `records` that Anagraphe refuses: %s", async (section, defect) => {
    const files = { ...vault(), "anagraphe.yml": `repository: {id: lab}\n${section}` };
    const index = service(files, settings);
    await index.rebuild(PATHS);
    expect(index.configurationProblem).toBe(`the configuration \`anagraphe.yml\`: ${defect}`);
    expect(index.destination({ repository: "lab", id: "item.old" })?.status).toBe("unknown");
  });

  it("reads the default record registry from a section `records` left empty", async () => {
    const files = { ...vault(), "anagraphe.yml": "repository: {id: lab}\nrecords:\n" };
    const index = service(files, settings);
    await index.rebuild(PATHS);
    expect(index.configurationProblem).toBeNull();
    expect(index.destination({ repository: "lab", id: "item.old" })?.status).toBe("found");
  });

  it("answers each configuration problem once while it lasts, an absent file included", async () => {
    const files: Record<string, string> = { ...vault() };
    delete files["anagraphe.yml"];
    const index = service(files, settings);
    await index.rebuild(PATHS);
    expect(index.newConfigurationProblem()).toBe("the configuration `anagraphe.yml` is absent");
    await index.rebuild(PATHS);
    expect(index.newConfigurationProblem()).toBeNull();

    files["anagraphe.yml"] = "repository: {id: lab}\nrecords: {}\n";
    await index.rebuild(PATHS);
    expect(index.newConfigurationProblem()).toBeNull();
    expect(index.configurationProblem).toBeNull();
  });

  it("reports a vault that has no identity without a configuration", async () => {
    const files = new MemoryFileSource(vault());
    const parser = new YamlDocumentParser();
    const loader = new FileSchemaLoader(files, new RegistryReader(files, () => DEFAULT_SETTINGS));
    const index = new RecordIndexService(
      parser,
      files,
      loader,
      () => DEFAULT_SETTINGS,
      () => "My Vault",
    );
    await index.rebuild(PATHS);
    expect(index.newConfigurationProblem()).toBe(
      "the vault has no identity: the name of its folder `My Vault` is no repository identifier, " +
        "and no configuration of Anagraphe declares one under `repository.id`",
    );
  });

  it("notifies a change of the destination of a target asked for", async () => {
    const files = vault();
    const index = service(files, settings);
    let calls = 0;
    index.onReferencesChanged(() => (calls += 1));
    await index.rebuild(PATHS);
    expect(calls).toBe(1);
    index.destination({ id: "item.c" });

    files["q/b.yml"] = `${MODELINE("../steps.schema.yaml")}id: item.d\n`;
    await index.indexFile("q/b.yml");
    expect(calls).toBe(1);

    files["q/c.yml"] = `${MODELINE("../steps.schema.yaml")}id: item.c\n`;
    await index.indexFile("q/c.yml");
    expect(calls).toBe(2);

    index.removeFile("q/c.yml");
    expect(calls).toBe(3);
  });
});

describe("entries named by references", () => {
  const CATALOG_SCHEMA = [
    "type: object",
    "properties:",
    "  _schema: { const: 'ex:catalog@1' }",
    "  title: { type: string }",
    "  streams: { type: object, additionalProperties: { type: object } }",
    "",
  ].join("\n");
  const REFERENCE = { schema: "ex:catalog@1", collection: ["streams"], key: null };
  const vault = (): Record<string, string> => ({
    "schemas.yml": "schema_version: 1\nschemas:\n  'ex:catalog@1': catalog.schema.yaml\n",
    "catalog.schema.yaml": CATALOG_SCHEMA,
    "catalog.yml": "_schema: ex:catalog@1\nstreams:\n  research: {}\n  teaching: {}\n",
    "by-path.yml": `${MODELINE("catalog.schema.yaml")}streams:\n  leisure: {}\n`,
    "other.yml": `${MODELINE("record.schema.yaml")}id: item.a\n`,
    "record.schema.yaml": RECORD_SCHEMA,
  });
  const settings = () => ({ ...DEFAULT_SETTINGS, schemaRegistry: "schemas.yml" });
  const PATHS = ["catalog.yml", "by-path.yml", "other.yml"];

  it("answers no entry before the first build, then the entries of records bound by `_schema`", async () => {
    const index = service(vault(), settings);
    expect(index.referenceEntries(REFERENCE)).toBeNull();
    await index.rebuild(PATHS);
    expect(index.referenceEntries(REFERENCE)).toEqual({
      records: 1,
      identifiers: ["research", "teaching"],
    });
  });

  it("keeps the entries of a record as the form reads its values", async () => {
    const files = vault();
    files["catalog.yml"] = "_schema: ex:catalog@1\nstreams:\n  'no': {}\n  yes: {}\n";
    const index = service(files, settings);
    await index.rebuild(PATHS);
    expect(index.referenceEntries(REFERENCE)?.identifiers).toEqual(["no", "yes"]);
  });

  it("refreshes instance checkers when a record changes without changing its address", async () => {
    const files = vault();
    const index = service(files, () => ({
      ...settings(),
      customCheckers: [
        { name: "links", module: "test", function: "links", schemas: ["ex:review@1"] },
      ],
    }));
    await index.rebuild(PATHS);
    let calls = 0;
    index.onReferencesChanged(() => (calls += 1));
    files["catalog.yml"] += "title: Revised\n";
    await index.indexFile("catalog.yml");
    expect(calls).toBe(1);
  });

  it("notifies a change of the entries of a reference asked for, and no other change", async () => {
    const files = vault();
    const index = service(files, settings);
    let calls = 0;
    index.onReferencesChanged(() => (calls += 1));
    await index.rebuild(PATHS);
    expect(calls).toBe(1);
    index.referenceEntries(REFERENCE);

    files["other.yml"] = `${MODELINE("record.schema.yaml")}id: item.b\n`;
    await index.indexFile("other.yml");
    files["catalog.yml"] = `${files["catalog.yml"]}title: Streams\n`;
    await index.indexFile("catalog.yml");
    expect(calls).toBe(1);

    files["catalog.yml"] = "_schema: ex:catalog@1\nstreams:\n  research: {}\n  admin: {}\n";
    await index.indexFile("catalog.yml");
    expect(calls).toBe(2);
    expect(index.referenceEntries(REFERENCE)?.identifiers).toEqual(["research", "admin"]);

    index.removeFile("catalog.yml");
    expect(calls).toBe(3);
    expect(index.referenceEntries(REFERENCE)).toEqual({ records: 0, identifiers: [] });
  });

  it("reads the entries again once the registry entry of a record is added", async () => {
    const files = vault();
    files["schemas.yml"] = "schema_version: 1\nschemas: {}\n";
    const index = service(files, settings);
    await index.rebuild(PATHS);
    expect(index.referenceEntries(REFERENCE)?.records).toBe(0);

    files["schemas.yml"] = "schema_version: 1\nschemas:\n  'ex:catalog@1': catalog.schema.yaml\n";
    await index.dependencyChanged("schemas.yml");
    expect(index.referenceEntries(REFERENCE)?.records).toBe(1);
  });

  it("answers no entry while a rebuild runs", async () => {
    const index = service(vault(), settings);
    await index.rebuild(PATHS);
    const rebuilding = index.rebuild(PATHS);
    expect(index.referenceEntries(REFERENCE)).toBeNull();
    await rebuilding;
    expect(index.referenceEntries(REFERENCE)?.records).toBe(1);
  });
});
