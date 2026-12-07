import { parseContractIdentifier } from "@kleisis/registry";
import { describe, expect, it } from "vitest";
import {
  exclusionOf,
  readSchemaDeclaration,
  resolveBinding,
  type PathRule,
} from "../../../src/domain";

/** Message of the reader of Kleisis on `text`, which is no contract identifier. */
function grammarMessage(text: string): string {
  try {
    parseContractIdentifier(text);
  } catch (error) {
    if (error instanceof Error) return error.message;
  }
  throw new Error(`${text} is a contract identifier`);
}

const RULES: readonly PathRule[] = [
  { pattern: "", schema: "ignored.schema.yaml" },
  { pattern: "records/**/*.yml", schema: "schemas/record.schema.yaml" },
  { pattern: "records/q.yml", schema: "schemas/second.schema.yaml" },
];

describe("schema binding", () => {
  it("prefers the logical schema field and resolves it through the registry", () => {
    const registry = new Map([["vault:record@1", "schemas/record.schema.yaml"]]);
    expect(
      resolveBinding("records/q.yml", "_schema: vault:record@1\nid: x\n", RULES, registry),
    ).toEqual({
      status: "bound",
      binding: {
        source: "schema-field",
        reference: "vault:record@1",
        schemaPath: "schemas/record.schema.yaml",
      },
    });
  });

  it("fails closed when the registry holds another major of the declared format", () => {
    const text = "_schema: vault:record@2\n# yaml-language-server: $schema=fallback.yaml\n";
    const registry = new Map([["vault:record@1", "schemas/record.schema.yaml"]]);
    expect(resolveBinding("q.yml", text, [], registry)).toMatchObject({
      status: "invalid",
      source: "schema-field",
      reference: "vault:record@2",
      reason:
        "the schema identifier is absent from the registry, which holds another major of `vault:record`",
    });
  });

  it("leaves an unregistered format of a registered owner unbound", () => {
    const text = "_schema: vault:configuration@1\n# yaml-language-server: $schema=fallback.yaml\n";
    const registry = new Map([["vault:record@1", "schemas/record.schema.yaml"]]);
    expect(resolveBinding("records/q.yml", text, RULES, registry)).toEqual({ status: "unbound" });
  });

  it("leaves a schema of an unknown owner unbound", () => {
    const registry = new Map([["vault:record@1", "schemas/record.schema.yaml"]]);

    expect(
      resolveBinding(
        "records/foreign.yml",
        "_schema: other:config@1\n# yaml-language-server: $schema=fallback.yaml\n",
        RULES,
        registry,
      ),
    ).toEqual({ status: "unbound" });
  });

  it("leaves a valid schema field unbound when no registry is available", () => {
    expect(resolveBinding("records/q.yml", "_schema: other:config@1\n", RULES)).toEqual({
      status: "unbound",
    });
  });

  it("rejects a malformed schema identifier before considering fallback", () => {
    const text = "_schema: malformed\n# yaml-language-server: $schema=fallback.yaml\n";
    expect(resolveBinding("records/q.yml", text, RULES)).toMatchObject({
      status: "invalid",
      source: "schema-field",
      reference: "malformed",
      reason: grammarMessage("malformed"),
    });
  });

  it.each([
    ["_schema:\n", ""],
    ['_schema: ""\n', '""'],
    ["_schema: wrong value\n", "wrong value"],
  ])(
    "rejects the present malformed field %j without applying a path rule",
    (declaration, written) => {
      expect(resolveBinding("records/q.yml", declaration, RULES)).toMatchObject({
        status: "invalid",
        source: "schema-field",
        reason: grammarMessage(written),
      });
    },
  );

  it.each(["a@b:c@1", "a:b:c@1"])("rejects the extra separator in %s", (identifier) => {
    expect(resolveBinding("q.yml", `_schema: ${identifier}\n`, [])).toMatchObject({
      status: "invalid",
      source: "schema-field",
    });
  });

  it.each([
    "Lab:term@1",
    "lab_x:term@1",
    "1lab:term@1",
    "lab-:term@1",
    "a--b:term@1",
    "lab.x:term@1",
    "lab:.term@1",
    "lab:term@0",
    "lab:term@01",
  ])("rejects %s, outside the grammar of a contract identifier of Kleisis", (identifier) => {
    const registry = new Map([["lab:other@1", "s.yml"]]);
    expect(resolveBinding("q.yml", `_schema: ${identifier}\n`, [], registry)).toMatchObject({
      status: "invalid",
      source: "schema-field",
      reference: identifier,
      reason: grammarMessage(identifier),
    });
  });

  it("admits a contract identifier whose name joins words by dots", () => {
    expect(resolveBinding("q.yml", "_schema: lab:view.term@2\n", [])).toEqual({
      status: "unbound",
    });
  });

  it("does not infer a registered format from a malformed registry key", () => {
    expect(
      resolveBinding("q.yml", "_schema: tool:record@1\n", [], new Map([["tool", "s.yml"]])),
    ).toEqual({ status: "unbound" });
  });

  it("does not mistake a nested control-like key for the record binding", () => {
    expect(resolveBinding("q.yml", "nested:\n  _schema: vault:nested@1\n", [])).toEqual({
      status: "unbound",
    });
  });

  it("prefers the modeline, resolved from the folder of the instance", () => {
    const text = "# yaml-language-server: $schema=../schemas/q.schema.yaml\n";
    expect(resolveBinding("records/q.yml", text, RULES)).toEqual({
      status: "bound",
      binding: {
        source: "modeline",
        reference: "../schemas/q.schema.yaml",
        schemaPath: "schemas/q.schema.yaml",
      },
    });
  });

  it("applies the first matching complete rule, from the vault root", () => {
    expect(resolveBinding("records/q.yml", "id: x\n", RULES)).toEqual({
      status: "bound",
      binding: {
        source: "path-rule",
        reference: "schemas/record.schema.yaml",
        schemaPath: "schemas/record.schema.yaml",
      },
    });
  });

  it("leaves a file unbound when no source names a schema", () => {
    expect(resolveBinding("notes/q.yml", "id: x\n", RULES)).toEqual({ status: "unbound" });
  });

  it("reports a remote schema and a path leaving the vault as invalid", () => {
    const remote = "# yaml-language-server: $schema=https://example.org/q.json\n";
    expect(resolveBinding("q.yml", remote, [])).toMatchObject({
      status: "invalid",
      reason: "remote schemas are not supported",
    });
    const outside = "# yaml-language-server: $schema=../q.json\n";
    expect(resolveBinding("q.yml", outside, [])).toMatchObject({
      status: "invalid",
      reason: "the path leaves the vault",
    });
  });

  it("reads the contract under the binding key that the consumer names", () => {
    const registry = new Map([["vault:record@1", "schemas/record.schema.yaml"]]);
    const text = "contract: vault:record@1\n_schema: vault:other@1\n";
    expect(resolveBinding("q.yml", text, [], registry, undefined, "contract")).toEqual({
      status: "bound",
      binding: {
        source: "schema-field",
        reference: "vault:record@1",
        schemaPath: "schemas/record.schema.yaml",
      },
    });
    expect(
      resolveBinding("q.yml", "_schema: vault:record@1\n", [], registry, undefined, "contract"),
    ).toEqual({ status: "unbound" });
  });

  it("refuses a binding key that is no property name", () => {
    expect(() => readSchemaDeclaration("a.b: x:y@1\n", "a.b")).toThrow(RangeError);
  });
});

describe("excluded paths", () => {
  it("returns the first excluded pattern matching the path", () => {
    const patterns = ["", "notes/*.yml", "templates/**", "templates/*.yml"];
    expect(exclusionOf("templates/project.yml", patterns)).toBe("templates/**");
    expect(exclusionOf("templates/sub/record.yml", patterns)).toBe("templates/**");
  });

  it("excludes no file outside every pattern, nor through a blank pattern", () => {
    expect(exclusionOf("records/templates/q.yml", ["templates/**"])).toBeNull();
    expect(exclusionOf("q.yml", ["", "  "])).toBeNull();
  });
});
