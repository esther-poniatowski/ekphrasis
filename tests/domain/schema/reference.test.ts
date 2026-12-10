/**
 * Guards the evaluation of a JSON Pointer inside a schema or a record, which reads its tokens
 * through `pointerTokens` of Anagraphe.
 */
import { describe, expect, it } from "vitest";
import { evaluatePointer } from "../../../src/domain/schema/reference";

describe("the evaluation of a JSON Pointer", () => {
  // The key `a~2b` exists, so only a reader that refuses the escape `~2` designates nothing.
  const root = { $defs: { "a/b": { "~c": 1 }, "a~2b": 2, items: ["x", "y"] } };

  it("designates the node of each escaped token and of each position", () => {
    expect(evaluatePointer(root, "")).toBe(root);
    expect(evaluatePointer(root, "/$defs/a~1b/~0c")).toBe(1);
    expect(evaluatePointer(root, "/$defs/items/1")).toBe("y");
  });

  it("designates nothing for an absent node or a text that is no pointer", () => {
    expect(evaluatePointer(root, "/$defs/missing")).toBeUndefined();
    expect(evaluatePointer(root, "/$defs/items/2")).toBeUndefined();
    expect(evaluatePointer(root, "$defs")).toBeUndefined();
    expect(evaluatePointer(root, "/$defs/a~2b")).toBeUndefined();
  });
});
