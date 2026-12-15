import { describe, expect, it } from "vitest";
import {
  DeclaredFileWatch,
  type DeclaredFileState,
} from "../../src/adapters/obsidian/declared-file-watch";

const REGISTRY = ".record-registry.yml";

/**
 * Watch over a mutable path and a mutable state, which the test changes between two checks;
 * started unless `started` is false.
 */
function watched(state: DeclaredFileState, path: string | null = REGISTRY, started = true) {
  const file = { path, state };
  const watch = new DeclaredFileWatch(
    () => file.path,
    () => Promise.resolve(file.state),
  );
  if (started) watch.start();
  return { file, watch };
}

describe("changes of a declared file left out of the file index", () => {
  it("reports nothing before its start, then the file at the first check", async () => {
    const { file, watch } = watched("100:10", REGISTRY, false);
    expect(await watch.check()).toBeNull();
    file.state = "200:10";
    expect(await watch.check()).toBeNull();
    watch.start();
    expect(await watch.check()).toEqual({ kind: "modify", path: REGISTRY, folder: false });
    expect(await watch.check()).toBeNull();
  });

  it("reports the file at the first check, then only after a change of its state", async () => {
    const { file, watch } = watched("100:10");
    const modified = { kind: "modify", path: REGISTRY, folder: false };
    expect(await watch.check()).toEqual(modified);
    expect(await watch.check()).toBeNull();
    file.state = "200:10";
    expect(await watch.check()).toEqual(modified);
    file.state = "200:12";
    expect(await watch.check()).toEqual(modified);
    expect(await watch.check()).toBeNull();
  });

  it("reports a deletion, then the file created again", async () => {
    const { file, watch } = watched("100:10");
    await watch.check();
    file.state = "absent";
    expect(await watch.check()).toEqual({ kind: "delete", path: REGISTRY, folder: false });
    expect(await watch.check()).toBeNull();
    file.state = "100:10";
    expect((await watch.check())?.kind).toBe("modify");
  });

  it("leaves a file of the file index to the events of the vault", async () => {
    const { watch } = watched("indexed", "record-registry.yml");
    expect(await watch.check()).toBeNull();
  });

  it("follows the path that the configuration declares", async () => {
    const { file, watch } = watched("100:10", null);
    expect(await watch.check()).toBeNull();
    file.path = REGISTRY;
    expect((await watch.check())?.path).toBe(REGISTRY);
    file.path = "meta/.records.yml";
    expect((await watch.check())?.path).toBe("meta/.records.yml");
  });
});
