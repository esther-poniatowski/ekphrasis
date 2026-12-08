import { describe, expect, it } from "vitest";
import {
  FieldLinkError,
  fieldLinkOfLinktext,
  fieldLinkOfQuery,
  fieldLinkOfUri,
  fieldOfFollowedSubpath,
  parseFieldLink,
  printIdentifierUri,
  printSubpath,
} from "../../../src/domain";

const byPath = (linkpath: string, field: (string | number)[]) => ({
  target: { kind: "path", linkpath },
  field,
});

const byIdentifier = (
  identifier: string,
  field: (string | number)[],
  vault: string | null = null,
) => ({
  target: { kind: "identifier", identifier, vault },
  field,
});

describe("field links by path", () => {
  it.each([
    [
      "[purpose](../trials/oscillation.yml#task.purpose)",
      "../trials/oscillation.yml",
      ["task", "purpose"],
    ],
    ["[[oscillation.yml#task.purpose]]", "oscillation.yml", ["task", "purpose"]],
    ["[[oscillation.yml#task.purpose|purpose]]", "oscillation.yml", ["task", "purpose"]],
    [
      "[[oscillation#subject.baselines[1].symbol]]",
      "oscillation",
      ["subject", "baselines", 1, "symbol"],
    ],
    ["[second baseline](q.yml#subject.baselines[1])", "q.yml", ["subject", "baselines", 1]],
    ['[[q.yml#progress["task.purpose"]|purpose]]', "q.yml", ["progress", "task.purpose"]],
    ["[[links.yml#baselines[1]|turbulent]]", "links.yml", ["baselines", 1]],
    ["[[q.yml]]", "q.yml", []],
    ["[[#task.purpose]]", "", ["task", "purpose"]],
  ])("parses %s", (text, linkpath, field) => {
    expect(parseFieldLink(text)).toEqual(byPath(linkpath, field));
  });

  it("decodes the percent-encoded spaces of a Markdown link, on each side of the hash sign", () => {
    expect(parseFieldLink('[note](my%20records/q.yml#notes["a%20b"])')).toEqual(
      byPath("my records/q.yml", ["notes", "a b"]),
    );
  });

  it("keeps the spaces of a destination between angle brackets", () => {
    expect(parseFieldLink("[purpose](<my records/q.yml#task.purpose>)")).toEqual(
      byPath("my records/q.yml", ["task", "purpose"]),
    );
  });

  it("keeps the brackets of the text of a Markdown link apart from its destination", () => {
    expect(parseFieldLink("[the [first] baseline](q.yml#subject.baselines[0])")).toEqual(
      byPath("q.yml", ["subject", "baselines", 0]),
    );
  });

  it("splits a decoded link text at its first hash sign", () => {
    expect(fieldLinkOfLinktext("records/q.yml#task.purpose")).toEqual(
      byPath("records/q.yml", ["task", "purpose"]),
    );
    expect(fieldLinkOfLinktext("records/q.yml")).toEqual(byPath("records/q.yml", []));
  });

  it("returns no field link for an embed", () => {
    expect(parseFieldLink("![[q.yml#task.purpose]]")).toBeNull();
  });

  it.each([
    ["[[q.yml#task.purpose", "is not closed"],
    ["[[links.yml#baselines[1]]]", "ends at its first"],
    ['[[q.yml#progress["task.purpose"]]]', "ends at its first"],
    ["[purpose](q.yml#task.purpose", "must take the form"],
    ["[purpose] (q.yml#task.purpose)", "must take the form"],
    ["[purpose](my records/q.yml#task.purpose)", "holds a space"],
    ["[purpose](q.yml#)", "no field path after its hash sign"],
    ["[[q.yml#]]", "no field path after its hash sign"],
    ["[purpose](q.yml#task..purpose)", "malformed field path"],
    ["[[q.yml#subject.baselines[*].symbol]]", "holds a wildcard"],
    ["[[q.yml#terms.*]]", "holds a wildcard"],
    ["[purpose](q.yml#task.%E0%A4%A)", "malformed percent-encoding"],
    ["q.yml#task.purpose", "no Markdown link"],
  ])("rejects %s", (text, reason) => {
    expect(() => parseFieldLink(text)).toThrow(FieldLinkError);
    expect(() => parseFieldLink(text)).toThrow(reason);
  });
});

describe("field links by identifier", () => {
  it.each([
    [
      "obsidian://ekphrasis?id=item.pendulum.sustained-oscillation&field=task.purpose",
      byIdentifier("item.pendulum.sustained-oscillation", ["task", "purpose"]),
    ],
    [
      "obsidian://ekphrasis?vault=research&id=lexicon&field=terms%5B%22a.b%22%5D",
      byIdentifier("lexicon", ["terms", "a.b"], "research"),
    ],
    ["obsidian://ekphrasis?id=apparatus.pendulum", byIdentifier("apparatus.pendulum", [])],
    ["obsidian://Ekphrasis/?id=a&field=", byIdentifier("a", [])],
    ["obsidian://ekphrasis?id=a%2Bb&field=x&unknown=1", byIdentifier("a+b", ["x"])],
  ])("parses %s", (uri, link) => {
    expect(fieldLinkOfUri(uri)).toEqual(link);
  });

  it("parses a URI written as a Markdown link, as an autolink and bare", () => {
    const link = byIdentifier("a", ["task", "purpose"]);
    expect(parseFieldLink("[purpose](obsidian://ekphrasis?id=a&field=task.purpose)")).toEqual(link);
    expect(parseFieldLink("<obsidian://ekphrasis?id=a&field=task.purpose>")).toEqual(link);
    expect(parseFieldLink("obsidian://ekphrasis?id=a&field=task.purpose")).toEqual(link);
  });

  it("returns no field link for another scheme or another action of Obsidian", () => {
    expect(parseFieldLink("[site](https://example.org/q.yml#task.purpose)")).toBeNull();
    expect(fieldLinkOfUri("obsidian://open?vault=v&file=q.yml")).toBeNull();
  });

  it("reads the decoded parameters passed to a protocol handler", () => {
    expect(
      fieldLinkOfQuery({ action: "ekphrasis", id: "a", field: 'notes["x y"]', vault: "" }),
    ).toEqual(byIdentifier("a", ["notes", "x y"]));
  });

  it.each([
    ["obsidian://ekphrasis?field=task.purpose", "names no record"],
    ["obsidian://ekphrasis?id=&field=task.purpose", "names no record"],
    ["obsidian://ekphrasis", "names no record"],
    ["obsidian://ekphrasis?id=a&id=b", "repeats the parameter `id`"],
    ["obsidian://ekphrasis?id=a&field=task[", "malformed field path"],
    ["obsidian://ekphrasis?id=a&field=subject.baselines%5B*%5D", "holds a wildcard"],
    ["obsidian://ekphrasis?id=%E0%A4%A", "malformed percent-encoding"],
  ])("rejects %s", (uri, reason) => {
    expect(() => fieldLinkOfUri(uri)).toThrow(FieldLinkError);
    expect(() => fieldLinkOfUri(uri)).toThrow(reason);
  });
});

describe("subpath passed by Obsidian to a view", () => {
  it("reads a field path holding brackets, and the empty subpath as the root", () => {
    expect(fieldOfFollowedSubpath("#rows[1].name")).toEqual(["rows", 1, "name"]);
    expect(fieldOfFollowedSubpath("")).toEqual([]);
  });

  it("reads a percent-encoded field path once decoded", () => {
    expect(fieldOfFollowedSubpath("#notes[%22a%20b%22]")).toEqual(["notes", "a b"]);
  });

  it.each(["#", "#a..b", "#a[*]", '#notes["open'])("refuses the subpath %s", (subpath) => {
    expect(() => fieldOfFollowedSubpath(subpath)).toThrow(FieldLinkError);
  });
});

describe("printing of field links", () => {
  it("prints the subpath of a field, empty for the root", () => {
    expect(printSubpath(["task", "purpose"])).toBe("#task.purpose");
    expect(printSubpath(["subject", "baselines", 1])).toBe("#subject.baselines[1]");
    expect(printSubpath([])).toBe("");
  });

  it("prints a URI of ekphrasis that parses back to the same link", () => {
    const uri = printIdentifierUri("item.pendulum", ["progress", "task.purpose"], "my vault");
    expect(uri).toBe(
      "obsidian://ekphrasis?vault=my%20vault&id=item.pendulum&field=progress%5B%22task.purpose%22%5D",
    );
    expect(fieldLinkOfUri(uri)).toEqual(
      byIdentifier("item.pendulum", ["progress", "task.purpose"], "my vault"),
    );
    expect(printIdentifierUri("item.pendulum", [])).toBe("obsidian://ekphrasis?id=item.pendulum");
  });
});
