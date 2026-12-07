/**
 * The conformance cases of Anagraphe, which the tests of Ekphrasis run on its own readings of
 * field paths and logical targets.
 *
 * The cases belong to Anagraphe and stay in its repository, under `specs/conformance/`; the
 * release tarball of `@anagraphe/read` does not hold them. The environment variable
 * `ANAGRAPHE_CONFORMANCE` names that folder, checked out at the tag of the installed package, as
 * the workflow of continuous integration does. Without the variable, the suites are skipped; with a
 * variable naming no case file, they fail.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readYaml } from "@anagraphe/read";

/** Name of the environment variable naming the folder of the conformance cases. */
export const CONFORMANCE_VARIABLE = "ANAGRAPHE_CONFORMANCE";

/** The folder of the conformance cases, or `null` when the environment names none. */
export const CONFORMANCE_FOLDER: string | null = process.env[CONFORMANCE_VARIABLE] || null;

/**
 * Reads the suite `name` of the conformance cases, as PyYAML reads it, or `null` when the
 * environment names no folder of cases.
 *
 * @throws Error When the folder holds no readable suite `name`.
 */
export function suite(name: string): Record<string, unknown> | null {
  if (CONFORMANCE_FOLDER === null) return null;
  const reading = readYaml(readFileSync(join(CONFORMANCE_FOLDER, name), "utf8"));
  if (!reading.ok || typeof reading.value !== "object" || reading.value === null) {
    throw new Error(`The conformance suite \`${name}\` holds no mapping.`);
  }
  return reading.value as Record<string, unknown>;
}

/** The cases listed under `key` in `suite`, none when the suite is skipped. */
export function casesOf<Case>(suite: Record<string, unknown> | null, key: string): Case[] {
  return suite === null ? [] : (suite[key] as Case[]);
}
