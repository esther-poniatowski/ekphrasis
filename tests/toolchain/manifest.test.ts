/**
 * Guards the declaration `anagrapheRead` of the plugin manifest: the build writes the
 * specification versions of the bundled read package of Anagraphe there, and Anagraphe compares
 * them with its own read side. A committed manifest that still names the versions of an earlier
 * package fails here until the next build.
 */
import { readFileSync } from "node:fs";
import { IMPLEMENTED_SPECIFICATION } from "@anagraphe/read";
import { describe, expect, it } from "vitest";

describe("the plugin manifest", () => {
  it("declares the specification versions of the bundled read package of Anagraphe", () => {
    const manifest = JSON.parse(readFileSync("manifest.json", "utf8")) as Record<string, unknown>;
    expect(manifest["anagrapheRead"]).toEqual(IMPLEMENTED_SPECIFICATION);
  });
});
