import { describe, expect, it } from "vitest";
import {
  CustomCheckerService,
  type CustomCheckerCall,
  type CustomCheckerItem,
  type CustomCheckerRunner,
} from "../../src/application";
import { buildFormModel, type JsonValue } from "../../src/domain";
import { YamlDocumentParser } from "../../src/infrastructure";
import { schemaSet } from "../support/schemas";

const parser = new YamlDocumentParser();
const registrations = [{ name: "project-check", module: "checks", function: "check" }];

class RecordingRunner implements CustomCheckerRunner {
  readonly calls: CustomCheckerCall[] = [];

  constructor(
    private readonly result: (
      call: CustomCheckerCall,
    ) => Promise<readonly CustomCheckerItem[]> = () => Promise.resolve([]),
  ) {}

  call(input: CustomCheckerCall): Promise<readonly CustomCheckerItem[]> {
    this.calls.push(input);
    return this.result(input);
  }

  restart(): Promise<void> {
    return Promise.resolve();
  }

  close(): Promise<void> {
    return Promise.resolve();
  }
}

async function validate(
  schema: JsonValue,
  text: string,
  runner: CustomCheckerRunner | null,
  resolveFile: (path: string) => string = (path) => `/vault/${path}`,
) {
  const schemas = schemaSet({ "record.schema.json": schema });
  const tree = parser.parse(text);
  const model = buildFormModel(schemas, tree, text);
  const service = new CustomCheckerService(
    () => registrations,
    () => runner,
    resolveFile,
  );
  return service.validate("records/a.yml", model, tree);
}

describe("custom checker validation", () => {
  it("passes a null answer to a field checker and skips an absent key", async () => {
    const runner = new RecordingRunner();
    const property = { type: ["string", "null"], "x-rules": [{ check: "project-check" }] };
    const schemas = schemaSet({
      "record.schema.json": { type: "object", properties: { claim: property, missing: property } },
    });
    const text = "claim: null";
    const tree = parser.parse(text);
    const model = buildFormModel(schemas, tree, text, undefined, "_schema", true);
    const service = new CustomCheckerService(
      () => registrations,
      () => runner,
      (path) => path,
    );
    await service.validate("record.yml", model, tree);
    expect(runner.calls).toMatchObject([{ path: "claim", value: null, instance: { claim: null } }]);
  });
  it("invokes a registered declaration with project data supplied through its ports", async () => {
    const runner = new RecordingRunner(() =>
      Promise.resolve([
        "Rejected claim",
        { message: "Related field", path: "other", severity: "warning" },
      ]),
    );
    const schema: JsonValue = {
      type: "object",
      properties: {
        claim: {
          type: "string",
          "x-rules": [{ check: "project-check", vocabulary: "terms.yml" }],
        },
        other: { type: "string" },
      },
    };

    const issues = await validate(schema, "claim: test\nother: context\n", runner);

    expect(runner.calls).toEqual([
      {
        checker: "project-check",
        value: "test",
        instance: { claim: "test", other: "context" },
        path: "claim",
        file: "/vault/records/a.yml",
        arguments: { vocabulary: "terms.yml" },
      },
    ]);
    expect(issues).toMatchObject([
      { id: "claim", checker: "project-check", severity: "error", message: "Rejected claim" },
      { id: "other", checker: "project-check", severity: "warning", message: "Related field" },
    ]);
  });

  it("skips unfilled fields and declarations whose names are not registered", async () => {
    const runner = new RecordingRunner();
    const schema: JsonValue = {
      type: "object",
      "x-unfilled": ["open"],
      properties: {
        empty: { "x-rules": [{ check: "project-check" }] },
        other: { "x-rules": [{ check: "another-project-check" }] },
      },
    };

    await expect(validate(schema, "empty: open\nother: value\n", runner)).resolves.toEqual([]);
    expect(runner.calls).toEqual([]);
  });

  it("reports that a registered checker could not run when the machine has no runner", async () => {
    const schema: JsonValue = {
      type: "object",
      properties: { claim: { "x-rules": [{ check: "project-check" }] } },
    };

    await expect(validate(schema, "claim: test\n", null)).resolves.toMatchObject([
      {
        id: "claim",
        checker: "project-check",
        severity: "warning",
        message:
          "The custom checker `project-check` did not run because Python checkers are unavailable.",
      },
    ]);
  });

  it("locates failures and malformed returned paths at the declaring field", async () => {
    const failure = new RecordingRunner(() => Promise.reject(new Error("checker failed")));
    const invalidPath = new RecordingRunner(() =>
      Promise.resolve([{ message: "bad path", path: "items[*]", severity: "error" }]),
    );
    const schema: JsonValue = {
      type: "object",
      properties: { claim: { "x-rules": [{ check: "project-check", severity: "warning" }] } },
    };

    await expect(validate(schema, "claim: test\n", failure)).resolves.toMatchObject([
      { id: "claim", severity: "warning", message: "checker failed" },
    ]);
    await expect(validate(schema, "claim: test\n", invalidPath)).resolves.toMatchObject([
      {
        id: "claim",
        message:
          'Invalid field path `items[*]` at offset 5: a field path names one node and holds no wildcard; write a key * as ["*"].',
      },
    ]);
  });
});

describe("instance checkers", () => {
  const instanceRegistration = {
    name: "tool",
    module: "ekphrasis_findings",
    function: "findings_log",
    schemas: ["tool:record@*"],
    arguments: { command: ["-m", "tool", "check", "{folder}"] },
  };
  const schema: JsonValue = {
    type: "object",
    properties: {
      title: { type: "string" },
      reading: { type: "string" },
      relations: {
        type: "array",
        items: {
          type: "object",
          properties: { key: { type: "string" }, expression: { type: "string" } },
        },
      },
    },
  };
  const text = "title: Relaxation\nrelations:\n  - key: f\n    expression: x = zz\n";

  async function check(
    runner: CustomCheckerRunner | null,
    reference: string,
    reason?: () => string,
    record = text,
  ) {
    const schemas = schemaSet({ "record.schema.json": schema });
    const tree = parser.parse(record);
    const model = buildFormModel(schemas, tree, record);
    const service = new CustomCheckerService(
      () => [instanceRegistration],
      () => runner,
      (path) => `/vault/${path}`,
      reason,
    );
    return service.validate("records/a.yml", model, tree, reference);
  }

  it("checks the whole instance of a matching schema with the arguments of the settings", async () => {
    const runner = new RecordingRunner();

    await check(runner, "tool:record@2");
    await check(runner, "other:record@2");

    expect(runner.calls).toEqual([
      {
        checker: "tool",
        value: { title: "Relaxation", relations: [{ key: "f", expression: "x = zz" }] },
        instance: { title: "Relaxation", relations: [{ key: "f", expression: "x = zz" }] },
        path: "",
        file: "/vault/records/a.yml",
        arguments: { command: ["-m", "tool", "check", "{folder}"] },
      },
    ]);
  });

  it("places a returned field path at its exact field", async () => {
    const runner = new RecordingRunner(() =>
      Promise.resolve([
        {
          message: "The expression is unresolved.",
          path: "relations[0].expression",
          severity: "error",
        },
      ]),
    );

    const issues = await check(runner, "tool:record@2");

    expect(issues).toEqual([
      expect.objectContaining({
        path: ["relations", 0, "expression"],
        id: "relations[0].expression",
      }),
    ]);
  });

  it("keeps the field that controls a returned issue", async () => {
    const runner = new RecordingRunner(() =>
      Promise.resolve([
        {
          message: "The current title requires an expression.",
          path: "relations[0].expression",
          controlled_by: "/title",
          severity: "error",
        },
      ]),
    );

    const issues = await check(runner, "tool:record@2");

    expect(issues).toEqual([
      expect.objectContaining({
        path: ["relations", 0, "expression"],
        controlledBy: ["title"],
      }),
    ]);
  });

  it("ignores a controlling decision that designates no form field", async () => {
    const runner = new RecordingRunner(() =>
      Promise.resolve(
        ["title", "/nothing", ""].map((controlled_by) => ({
          message: "The checker supplied an unusable controller.",
          path: "relations[0].expression",
          controlled_by,
          severity: "error" as const,
        })),
      ),
    );

    const issues = await check(runner, "tool:record@2");

    expect(issues.map((item) => item.controlledBy)).toEqual([undefined, undefined, undefined]);
  });

  it("places a finding of a findings log at its field and keeps what the tool states", async () => {
    const runner = new RecordingRunner(() =>
      Promise.resolve([
        {
          message: "relations.expression -> zz",
          location: "path:notes/record.yml#/relations/0/expression",
          discriminator: "zz",
          severity: "error",
          rule: "area/unresolved",
          source_file: "notes/record.yml",
          properties: { "tool/class": "conformance", "tool/repair": "Every identifier resolves." },
        },
        { message: "No reading", location: "path:notes/record.yml#/reading", severity: "error" },
        { message: "Elsewhere", pointer: "/nothing", severity: "error" },
        {
          message: "Typed",
          location: "path:notes/record.yml#term:lexicon",
          severity: "warning",
        },
        { message: "Whole", location: "path:notes/record.yml", severity: "warning" },
      ]),
    );

    const issues = await check(runner, "tool:record@2");

    expect(issues).toEqual([
      {
        path: ["relations", 0, "expression"],
        id: "relations[0].expression",
        checker: "tool",
        severity: "error",
        missing: false,
        message: "relations.expression -> zz",
        origin: {
          rule: "area/unresolved",
          sourceFile: "notes/record.yml",
          locus: "/relations/0/expression",
          discriminator: "zz",
          properties: { "tool/class": "conformance", "tool/repair": "Every identifier resolves." },
        },
      },
      {
        path: ["reading"],
        id: "reading",
        checker: "tool",
        severity: "error",
        missing: true,
        message: "No reading",
        origin: { locus: "/reading" },
      },
      {
        path: ["nothing"],
        id: "nothing",
        checker: "tool",
        severity: "error",
        missing: false,
        message: "Elsewhere",
        origin: { locus: "/nothing" },
      },
      {
        path: [],
        id: "",
        checker: "tool",
        severity: "warning",
        missing: false,
        message: "Typed",
        origin: { locus: "term:lexicon" },
      },
      {
        path: [],
        id: "",
        checker: "tool",
        severity: "warning",
        missing: false,
        message: "Whole",
        origin: { locus: "" },
      },
    ]);
  });

  describe("keyed entries and discriminators", () => {
    const keyed = [
      "title: Relaxation",
      "relations:",
      "  - key: f",
      "    expression: x = y",
      "  - key: g",
      "    expression: u = zz",
      "",
    ].join("\n");

    async function placed(item: CustomCheckerItem): Promise<readonly (string | number)[]> {
      const runner = new RecordingRunner(() => Promise.resolve([item]));
      const issues = await check(runner, "tool:record@2", undefined, keyed);
      return issues[0]?.path ?? [];
    }

    it("enters the entry that a keyed token names, wherever it lies in the list", async () => {
      const location = "path:record.yml#/relations/key=g/expression";
      await expect(placed({ message: "m", location, severity: "error" })).resolves.toEqual([
        "relations",
        1,
        "expression",
      ]);
    });

    it("keeps the list when no single entry holds the keyed token", async () => {
      const location = "path:record.yml#/relations/key=h/expression";
      await expect(placed({ message: "m", location, severity: "error" })).resolves.toEqual([
        "relations",
      ]);
    });

    it("reads a discriminator as content, never as the rest of a path", async () => {
      for (const discriminator of ["g/expression", "key=g/expression", "1/expression"]) {
        const item = {
          message: "m",
          location: "path:record.yml#/relations",
          discriminator,
          severity: "error" as const,
        };
        await expect(placed(item)).resolves.toEqual(["relations"]);
      }
    });

    it("groups an issue under a controlling field named by a keyed token", async () => {
      const runner = new RecordingRunner(() =>
        Promise.resolve([
          {
            message: "m",
            path: "title",
            controlled_by: "/relations/key=g/expression",
            severity: "error" as const,
          },
        ]),
      );
      const issues = await check(runner, "tool:record@2", undefined, keyed);
      expect(issues[0]?.controlledBy).toEqual(["relations", 1, "expression"]);
    });

    it("reports a location name that no producer writes at the declaring field", async () => {
      const runner = new RecordingRunner(() =>
        Promise.resolve([{ message: "m", location: "path:record.yml#", severity: "error" }]),
      );
      const issues = await check(runner, "tool:record@2", undefined, keyed);
      expect(issues.map(({ path, message }) => [path, message.includes("ends with #")])).toEqual([
        [[], true],
      ]);
    });
  });

  it("keeps a checker context outside the issue list", async () => {
    const runner = new RecordingRunner(() =>
      Promise.resolve([
        {
          kind: "context",
          label: "Completion target",
          value: "example-target",
          description: "Checks completion through the example target.",
          properties: { "tool/class": "diagnosis", "tool/documentation": "docs/scopes.md" },
        },
        { kind: "context", label: "Scope", value: "all", properties: {} },
      ]),
    );
    const schemas = schemaSet({ "record.schema.json": schema });
    const tree = parser.parse(text);
    const model = buildFormModel(schemas, tree, text);
    const service = new CustomCheckerService(
      () => [instanceRegistration],
      () => runner,
      (path) => `/vault/${path}`,
    );

    await expect(
      service.validateReport("records/a.yml", model, tree, "tool:record@2"),
    ).resolves.toEqual({
      issues: [],
      contexts: [
        {
          checker: "tool",
          label: "Completion target",
          value: "example-target",
          description: "Checks completion through the example target.",
          properties: { "tool/class": "diagnosis", "tool/documentation": "docs/scopes.md" },
        },
        { checker: "tool", label: "Scope", value: "all" },
      ],
    });
  });

  it("states at the root why the checker could not run on this machine", async () => {
    const issues = await check(null, "tool:record@2", () => "Python checkers run on desktop only");

    expect(issues).toMatchObject([
      {
        id: "",
        checker: "tool",
        severity: "warning",
        message:
          "The custom checker `tool` did not run because Python checkers run on desktop only.",
      },
    ]);
  });
});
