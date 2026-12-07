/**
 * Reads the logical schema identifier declared by a YAML instance under its binding key.
 *
 * Reading the top-level field from source allows Ekphrasis to locate the schema before parsing
 * the rest of a record, including when that record is broken. The grammar of a contract
 * identifier belongs to Kleisis, whose package `@kleisis/registry` reads it.
 */
import {
  isContractIdentifier,
  parseContractIdentifier,
  type ContractIdentifier,
} from "@kleisis/registry";
import { DEFAULT_BINDING_KEY, isBindingKey } from "../schema/binding-key";

const SCHEMA_FIELD_VALUE = /^\s*(?:["']([^"']+)["']|([^#\s]+))\s*(?:#.*)?$/;

/** Presence and readable scalar value of the root field named by the binding key. */
export type SchemaFieldDeclaration =
  | { readonly status: "absent" }
  | { readonly status: "declared"; readonly value: string | null; readonly raw: string };

/** Logical schema identifier declared by a top-level field, or `null` when none is declared. */
export function readSchemaField(
  text: string,
  bindingKey: string = DEFAULT_BINDING_KEY,
): string | null {
  const declaration = readSchemaDeclaration(text, bindingKey);
  return declaration.status === "declared" ? declaration.value : null;
}

/**
 * Reads whether the root key `bindingKey` is absent or declares a readable scalar.
 *
 * @throws {RangeError} When `bindingKey` is not a property name that a binding key admits.
 */
export function readSchemaDeclaration(
  text: string,
  bindingKey: string = DEFAULT_BINDING_KEY,
): SchemaFieldDeclaration {
  if (!isBindingKey(bindingKey)) throw new RangeError(`invalid binding key ${bindingKey}`);
  const fieldKey = new RegExp(`^${bindingKey}\\s*:(.*)$`, "u");
  for (const raw of text.split(/\r?\n/u)) {
    const field = fieldKey.exec(raw);
    if (field === null) continue;
    const source = field[1] ?? "";
    const value = SCHEMA_FIELD_VALUE.exec(source);
    return {
      status: "declared",
      value: value === null ? null : (value[1] ?? value[2] ?? null),
      raw: source.trim(),
    };
  }
  return { status: "absent" };
}

/**
 * Parts of the contract identifier `value`, as `@kleisis/registry` reads them, or `null` when
 * `value` breaks the grammar of a contract identifier.
 */
export function parseSchemaIdentifier(value: string): ContractIdentifier | null {
  return isContractIdentifier(value) ? parseContractIdentifier(value) : null;
}

/**
 * Why `value` is no contract identifier, in the message of `@kleisis/registry`, which names the
 * grammar; `null` when `value` is a contract identifier.
 */
export function contractIdentifierDefect(value: unknown): string | null {
  try {
    parseContractIdentifier(value);
    return null;
  } catch (error) {
    if (error instanceof Error) return error.message;
    throw error;
  }
}
