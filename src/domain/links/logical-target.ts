/**
 * Logical targets written as values: the mapping `{repository, id, unit}` of the addressing of
 * Anagraphe, which names a record by its identifier, and optionally a unit of that record and the
 * repository holding it.
 *
 * This reading keeps the keys of a target that names a record, each holding a string. The patterns
 * of the identifiers belong to the addressing resource of Anagraphe, against which the schema of
 * the producer validates the value, so this reading does not repeat them. The reading moves to the
 * TypeScript read package of Anagraphe together with the index of identifiers.
 */
import { isJsonObject, type JsonValue } from "../schema/json";

/** A logical target naming a record of a repository, and optionally a unit of that record. */
export interface LogicalTarget {
  /** Identifier of the repository holding the record, or `null` when the target omits it. */
  readonly repository: string | null;
  /** Identifier of the record. */
  readonly id: string;
  /** Identifier of a unit of the record, or `null` when the target names the whole record. */
  readonly unit: string | null;
}

const KEYS: readonly string[] = ["repository", "id", "unit"];

/**
 * Reads `value` as a logical target naming a record. Returns `null` for a value other than a
 * mapping, a mapping holding a key other than `repository`, `id` and `unit`, a mapping without
 * `id`, and a mapping holding a key whose value is not a string.
 */
export function readLogicalTarget(value: JsonValue): LogicalTarget | null {
  if (!isJsonObject(value)) return null;
  const keys = Object.keys(value);
  if (keys.some((key) => !KEYS.includes(key))) return null;
  if (keys.some((key) => typeof value[key] !== "string")) return null;
  const text = (key: string): string | null => {
    const component = value[key];
    return typeof component === "string" ? component : null;
  };
  const id = text("id");
  if (id === null) return null;
  return { repository: text("repository"), id, unit: text("unit") };
}
