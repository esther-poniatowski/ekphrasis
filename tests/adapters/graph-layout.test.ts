import { describe, expect, it } from "vitest";
import { layoutGraph } from "../../src/adapters/obsidian/ui/sections/graph-layout";

describe("graph layout", () => {
  it("places a directed path in successive chronological rows", () => {
    const layout = layoutGraph(
      [
        { id: "root", root: true },
        { id: "activity", root: false },
        { id: "output", root: false },
      ],
      [
        { source: "root", target: "activity" },
        { source: "activity", target: "output" },
      ],
    );

    expect(layout.nodes.get("root")?.y).toBeLessThan(layout.nodes.get("activity")?.y ?? 0);
    expect(layout.nodes.get("activity")?.y).toBeLessThan(layout.nodes.get("output")?.y ?? 0);
    expect(layout.nodes.get("root")?.x).toBe(layout.nodes.get("activity")?.x);
    expect(layout.nodes.get("activity")?.x).toBe(layout.nodes.get("output")?.x);
  });

  it("places the incoming activity and input directly above a declared root", () => {
    const layout = layoutGraph(
      [
        { id: "goal", root: true },
        { id: "framing", root: false },
        { id: "input", root: false },
        { id: "task", root: false },
      ],
      [
        { source: "input", target: "framing" },
        { source: "framing", target: "goal" },
        { source: "goal", target: "task" },
      ],
    );

    const route = ["input", "framing", "goal", "task"].map((id) => layout.nodes.get(id));
    expect(route.every((node) => node?.x === route[0]?.x)).toBe(true);
    expect(route.map((node) => node?.y)).toEqual(
      [...route].map((node) => node?.y).sort((left, right) => (left ?? 0) - (right ?? 0)),
    );
  });

  it("terminates on a cycle and keeps every node", () => {
    const layout = layoutGraph(
      [
        { id: "a", root: true },
        { id: "b", root: false },
      ],
      [
        { source: "a", target: "b" },
        { source: "b", target: "a" },
      ],
    );

    expect([...layout.nodes]).toHaveLength(2);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
  });

  it("keeps a declared root route in the first column ahead of independent components", () => {
    const layout = layoutGraph(
      [
        { id: "unrelated", root: false },
        { id: "side", root: false },
        { id: "goal", root: true },
        { id: "task", root: false },
        { id: "result", root: false },
        { id: "review", root: false },
      ],
      [
        { source: "unrelated", target: "side" },
        { source: "goal", target: "task" },
        { source: "task", target: "result" },
        { source: "result", target: "review" },
      ],
    );

    const route = ["goal", "task", "result", "review"].map((id) => layout.nodes.get(id));
    expect(route.every((node) => node?.x === route[0]?.x)).toBe(true);
    expect(route.map((node) => node?.y)).toEqual(
      [...route].map((node) => node?.y).sort((left, right) => (left ?? 0) - (right ?? 0)),
    );
    expect(layout.nodes.get("unrelated")?.x).toBeGreaterThan(route[0]?.x ?? 0);
  });

  it("places parallel successors in distinct columns of the same chronological row", () => {
    const layout = layoutGraph(
      [
        { id: "root", root: true },
        { id: "first-task", root: false },
        { id: "second-task", root: false },
      ],
      [
        { source: "root", target: "first-task" },
        { source: "root", target: "second-task" },
      ],
    );

    expect(layout.nodes.get("first-task")?.y).toBe(layout.nodes.get("second-task")?.y);
    expect(layout.nodes.get("first-task")?.x).not.toBe(layout.nodes.get("second-task")?.x);
  });

  it("uses the requested card height without changing the branch columns", () => {
    const compact = layoutGraph(
      [
        { id: "root", root: true },
        { id: "result", root: false },
      ],
      [{ source: "root", target: "result" }],
      { nodeHeight: 100 },
    );
    const expanded = layoutGraph(
      [
        { id: "root", root: true },
        { id: "result", root: false },
      ],
      [{ source: "root", target: "result" }],
      { nodeHeight: 200 },
    );

    expect(compact.nodes.get("root")?.x).toBe(expanded.nodes.get("root")?.x);
    expect(compact.nodes.get("result")?.x).toBe(expanded.nodes.get("result")?.x);
    expect(compact.nodes.get("result")?.y).toBeLessThan(expanded.nodes.get("result")?.y ?? 0);
    expect(compact.height).toBeLessThan(expanded.height);
  });
});
