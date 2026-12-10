/**
 * Guards the dependency rule of `docs/architecture/layers.md`, as the ESLint configuration
 * enforces it: each planted import that leaves the admitted dependencies of its layer fails the
 * lint check, and each admitted import passes.
 *
 * The planted files are linted in memory with the repository configuration, restricted to the
 * rule `no-restricted-imports`. The type-aware parser project is turned off, since a planted file
 * belongs to no TypeScript program and the boundary rule reads no type.
 */
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint({
  overrideConfigFile: "config/tools/eslint.config.mjs",
  overrideConfig: { languageOptions: { parserOptions: { project: null } } },
  ruleFilter: ({ ruleId }) => ruleId === "no-restricted-imports",
});

/** The messages of the boundary rule on one import placed in a file of a layer. */
async function boundaryMessages(layer: string, source: string): Promise<string[]> {
  const [result] = await eslint.lintText(`import { x } from "${source}";\nexport const y = x;\n`, {
    filePath: `src/${layer}/planted/planted.ts`,
  });
  return (result?.messages ?? []).map((message) => `${message.ruleId}: ${message.message}`);
}

describe("the dependency rule between layers", () => {
  it.each([
    ["domain", "../application"],
    ["domain", "../../application"],
    ["domain", "../application/settings"],
    ["domain", "../../infrastructure"],
    ["domain", "../../adapters/obsidian/plugin"],
    ["domain", "node:fs"],
    ["domain", "fs"],
    ["domain", "ajv"],
    ["domain", "yaml"],
    ["domain", "obsidian"],
    ["domain", "@elenchos/profile"],
    ["application", "../infrastructure"],
    ["application", "../../infrastructure"],
    ["application", "../../infrastructure/schema/schema-loader"],
    ["application", "../adapters"],
    ["application", "node:child_process"],
    ["application", "ajv"],
    ["application", "preact/hooks"],
    ["infrastructure", "../adapters"],
    ["infrastructure", "../../adapters/obsidian/plugin"],
    ["infrastructure", "obsidian"],
  ])("rejects in the %s layer an import of %s", async (layer, source) => {
    expect(await boundaryMessages(layer, source)).not.toEqual([]);
  });

  it.each([
    ["domain", "../form/model"],
    ["domain", "@anagraphe/read"],
    ["domain", "@kleisis/registry"],
    ["application", "../../domain"],
    ["application", "@elenchos/profile"],
    ["infrastructure", "../../application"],
    ["infrastructure", "node:fs/promises"],
    ["infrastructure", "yaml"],
    ["adapters", "obsidian"],
    ["adapters", "../infrastructure"],
  ])("admits in the %s layer an import of %s", async (layer, source) => {
    expect(await boundaryMessages(layer, source)).toEqual([]);
  });
});
