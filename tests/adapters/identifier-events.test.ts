import { describe, expect, it } from "vitest";
import {
  applyVaultChange,
  type RecordIndexUpdates,
  type VaultChange,
} from "../../src/adapters/obsidian/identifier-events";

/** Index recording each call, in order. */
function recorder(): { index: RecordIndexUpdates; calls: string[] } {
  const calls: string[] = [];
  const index: RecordIndexUpdates = {
    configures: (path) => path === "config/anagraphe.yml",
    rebuild: (paths) => {
      calls.push(`rebuild ${paths.join(",")}`);
      return Promise.resolve();
    },
    indexFile: (path) => {
      calls.push(`index ${path}`);
      return Promise.resolve();
    },
    removeFile: (path) => {
      calls.push(`remove ${path}`);
    },
    renameFile: (oldPath, newPath) => {
      calls.push(`rename ${oldPath} ${newPath}`);
      return Promise.resolve();
    },
    dependencyChanged: (path) => {
      calls.push(`dependency ${path}`);
      return Promise.resolve();
    },
  };
  return { index, calls };
}

async function route(change: VaultChange): Promise<string[]> {
  const { index, calls } = recorder();
  await applyVaultChange(index, change, () => ["a.yml", "b.yaml"]);
  return calls;
}

describe("routing of the changes of the vault to the index of records", () => {
  it("indexes a created or changed YAML file, then reports it as a possible schema", async () => {
    expect(await route({ kind: "create", path: "q/a.yml", folder: false })).toEqual([
      "index q/a.yml",
      "dependency q/a.yml",
    ]);
    expect(await route({ kind: "modify", path: "s/r.schema.yaml", folder: false })).toEqual([
      "index s/r.schema.yaml",
      "dependency s/r.schema.yaml",
    ]);
  });

  it("indexes a changed note or JSON document, which the read package reads as a record", async () => {
    expect(await route({ kind: "modify", path: "notes/a.md", folder: false })).toEqual([
      "index notes/a.md",
      "dependency notes/a.md",
    ]);
    expect(await route({ kind: "modify", path: "s/r.schema.json", folder: false })).toEqual([
      "index s/r.schema.json",
      "dependency s/r.schema.json",
    ]);
  });

  it("reports a changed file of another format as a possible dependency only", async () => {
    expect(await route({ kind: "modify", path: "images/a.png", folder: false })).toEqual([
      "dependency images/a.png",
    ]);
  });

  it("forgets a deleted file", async () => {
    expect(await route({ kind: "delete", path: "q/a.yml", folder: false })).toEqual([
      "remove q/a.yml",
      "dependency q/a.yml",
    ]);
  });

  it("moves a renamed YAML file, and forgets a file renamed to another extension", async () => {
    expect(
      await route({ kind: "rename", path: "q/b.yml", oldPath: "q/a.yml", folder: false }),
    ).toEqual(["rename q/a.yml q/b.yml", "dependency q/a.yml", "dependency q/b.yml"]);
    expect(
      await route({ kind: "rename", path: "q/a.txt", oldPath: "q/a.yml", folder: false }),
    ).toEqual(["remove q/a.yml", "dependency q/a.yml", "dependency q/a.txt"]);
  });

  it("rebuilds the index after a change of a folder", async () => {
    expect(await route({ kind: "rename", path: "new", oldPath: "old", folder: true })).toEqual([
      "rebuild a.yml,b.yaml",
    ]);
    expect(await route({ kind: "delete", path: "old", folder: true })).toEqual([
      "rebuild a.yml,b.yaml",
    ]);
  });

  it("rebuilds the index after a change of the configuration of Anagraphe", async () => {
    expect(await route({ kind: "modify", path: "config/anagraphe.yml", folder: false })).toEqual([
      "rebuild a.yml,b.yaml",
    ]);
    expect(
      await route({
        kind: "rename",
        path: "config/old.yml",
        oldPath: "config/anagraphe.yml",
        folder: false,
      }),
    ).toEqual(["rebuild a.yml,b.yaml"]);
  });
});
