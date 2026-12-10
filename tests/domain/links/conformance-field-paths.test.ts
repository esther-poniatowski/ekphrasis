/**
 * The conformance cases of the field paths of Anagraphe, `field-paths.yml`, run on the readings
 * of Ekphrasis: the field path of a link subpath, the subpath printed for a field, and the
 * declaration `x-identifier` of a schema. The parsers that Ekphrasis bundles from
 * `@anagraphe/read` give each rejection its reason and its offset.
 *
 * The cases of the expansion of patterns run through the expansion of the paths of a rule,
 * `InstanceData.expand`. It names the nodes of each case, and designates beside them the absent
 * fields of the literal tail after the last wildcard, since a rule names an absent field to report
 * it. The cases of the conversions to and from a JSON Pointer read no function of Ekphrasis:
 * Ekphrasis converts the pointer of a validator error and evaluates a pointer through
 * `fromPointer` and `pointerTokens` of the read package, which these cases test in Anagraphe.
 */
import {
  ANY_ITEM,
  ANY_KEY,
  FieldPathError,
  parseFieldPath,
  parseFieldPathPattern,
  printFieldPath,
  type PatternSegment,
} from "@anagraphe/read";
import { describe, expect, it } from "vitest";
import { identifierDefects } from "../../../src/application/anagraphe-adapters";
import {
  FieldLinkError,
  InstanceData,
  UnfilledValues,
  fieldOfSubpath,
  printSubpath,
  type JsonValue,
} from "../../../src/domain";
import { CONFORMANCE_VARIABLE, casesOf, suite } from "../../support/anagraphe-conformance";
import { schemaSet } from "../../support/schemas";

const SUITE = suite("field-paths.yml");

interface ParseCase {
  readonly id: string;
  readonly text: string;
  readonly segments: unknown[];
  readonly printed: string;
}

interface Rejection {
  readonly id: string;
  readonly text: string;
  readonly reason: string;
  readonly offset: number;
}

const PATHS = casesOf<ParseCase>(SUITE, "paths");
const INVALID_PATHS = casesOf<Rejection>(SUITE, "invalid-paths");
const PATTERNS = casesOf<ParseCase>(SUITE, "patterns");
const INVALID_PATTERNS = casesOf<Rejection>(SUITE, "invalid-patterns");
const PROPERTY_PATHS = casesOf<string>(SUITE, "property-paths");

interface ExpansionCase {
  readonly id: string;
  readonly pattern: string;
  readonly document: JsonValue;
  readonly paths: string[];
}

const EXPANSIONS = casesOf<ExpansionCase>(SUITE, "expansions");

/** Segments of a case, each wildcard written as `{any: item}` or `{any: key}`. */
function segments(written: unknown[]): PatternSegment[] {
  return written.map((item) => {
    if (typeof item !== "object" || item === null) return item as string | number;
    return (item as { any: string }).any === "item" ? ANY_ITEM : ANY_KEY;
  });
}

/** Schema keywords declaring the nested properties `names`, the last one a string. */
function declaring(names: readonly string[]): { [key: string]: JsonValue } {
  const [name, ...rest] = names;
  if (name === undefined) return { type: "string" };
  return { type: "object", properties: { [name]: declaring(rest) } };
}

/** Error thrown by `run`, or `null` when it returns. */
function thrown(run: () => unknown): unknown {
  try {
    run();
    return null;
  } catch (error) {
    return error;
  }
}

describe.skipIf(SUITE === null)(`the field paths of Anagraphe (${CONFORMANCE_VARIABLE})`, () => {
  it("name the resource of the addressing", () => {
    expect(SUITE?.["definitions"]).toEqual({ path: "field-path", pattern: "field-path-pattern" });
  });

  describe.each(PATHS)("the path $id", (path) => {
    it("is the field of a link subpath, printed back in its canonical form", () => {
      const subpath = path.text === "" ? "" : `#${path.text}`;
      expect(fieldOfSubpath(subpath)).toEqual(path.segments);
      const printed = printSubpath(path.segments as (string | number)[]);
      expect(printed).toBe(path.printed === "" ? "" : `#${path.printed}`);
      expect(fieldOfSubpath(printed)).toEqual(path.segments);
    });
  });

  describe.each(INVALID_PATHS)("the invalid path $id", (rejection) => {
    it("designates no field, and fails with its reason at its offset", () => {
      expect(thrown(() => fieldOfSubpath(`#${rejection.text}`))).toBeInstanceOf(FieldLinkError);
      const error = thrown(() => parseFieldPath(rejection.text));
      expect(error).toBeInstanceOf(FieldPathError);
      const { reason, offset } = error as FieldPathError;
      expect({ reason, offset }).toEqual({ reason: rejection.reason, offset: rejection.offset });
    });
  });

  describe.each(PATTERNS)("the pattern $id", (pattern) => {
    it("parses into its segments and prints in its canonical form", () => {
      const parsed = parseFieldPathPattern(pattern.text);
      expect(parsed).toEqual(segments(pattern.segments));
      expect(printFieldPath(parsed)).toBe(pattern.printed);
    });
  });

  describe.each(INVALID_PATTERNS)("the invalid pattern $id", (rejection) => {
    it("fails with its reason at its offset", () => {
      const error = thrown(() => parseFieldPathPattern(rejection.text));
      expect(error).toBeInstanceOf(FieldPathError);
      const { reason, offset } = error as FieldPathError;
      expect({ reason, offset }).toEqual({ reason: rejection.reason, offset: rejection.offset });
    });
  });

  describe.each(EXPANSIONS)("the expansion $id", (expansion) => {
    it("names its nodes through the paths of a rule, and absent fields only in the last tail", () => {
      const pattern = parseFieldPathPattern(expansion.pattern);
      const data = new InstanceData(expansion.document, new UnfilledValues([]));
      const paths = data.expand([], pattern);
      const present = paths.filter((path) => data.at(path) !== undefined);
      expect(present.map(printFieldPath)).toEqual(expansion.paths);
      const last = pattern.findLastIndex((segment) => segment === ANY_ITEM || segment === ANY_KEY);
      const tail = pattern.slice(last + 1);
      for (const absent of paths.filter((path) => data.at(path) === undefined)) {
        expect(tail.length).toBeGreaterThan(0);
        expect(absent.slice(absent.length - tail.length)).toEqual(tail);
      }
    });
  });

  describe.each(PROPERTY_PATHS)("the property path %s", (path) => {
    it("is admitted as the declaration x-identifier of a schema", () => {
      const schemas = schemaSet({
        "s/record.schema.json": { "x-identifier": path, ...declaring(path.split(".")) },
      });
      expect(identifierDefects(schemas)).toEqual([]);
    });
  });
});
