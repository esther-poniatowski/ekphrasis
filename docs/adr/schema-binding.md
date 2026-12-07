---
tags:
  - decision
index: "[Architecture decisions](docs/adr/_index.md)"
aliases:
  - Schema binding
status: accepted
---
# Schema binding

> [!QUESTION] Goal: how does ekphrasis find the schema of an instance?

**Amended** on 2026-12-07: Ekphrasis reads the registry through `@kleisis/registry`, the TypeScript reader of Kleisis, which owns the keys, the versions and the markers of the format. The statements below on the markers and the versions of the registry describe that format as Kleisis defined it on the date of this decision; the reader of Kleisis now decides them.

**Amended** on 2026-12-07: Ekphrasis reads a contract identifier through `isContractIdentifier` and `parseContractIdentifier` of `@kleisis/registry`, and reports a malformed identifier by the message of Kleisis. The consequences below name the grammar of Kleisis instead of a form of their own.

The schema determines the form, the skeleton and the checks. Therefore, Ekphrasis must select the schema before opening a record as a form. Each served project chooses one of three sources. The record can declare a logical identifier or a modeline. Otherwise, the vault can impose a path pattern.

## Decision

Ekphrasis first resolves a top-level `_schema` field through a configured registry. When that field is absent, a modeline names the schema. If the record has neither field nor modeline, the first matching path rule names the schema. The [binding sources](../features/instance-files.md#^binding-sources) record this order.

## Constraints

- **Explicit data**: a canonical record contract must be readable by every consumer.
- **Portable files**: a moved instance must keep its schema contract.
- **Stable identity**: the contract identifier must not depend on the local path of the schema.
- **Interoperability**: the binding should be readable by YAML tools outside Obsidian.
- **Foreign formats**: a file whose format admits no additional key, such as the configuration of another tool, must be bound without a change to its data.
- **Rewritten files**: a file that a program rewrites without its comments must keep its binding.

## Options weighed

| Option | Benefit | Cost |
| --- | --- | --- |
| Logical `_schema` resolved through a registry | Programs share one portable identity, whereas each vault selects a local path | The vault must generate and configure a registry |
| Modeline comment `# yaml-language-server: $schema=<path>` | The file carries a path that the YAML language server also reads, and a file whose format admits no additional key is bound by a comment | A move can invalidate the relative path, and a tool that rewrites comments can remove it |
| Key of the data naming the record type, such as `type` | — | The name of the key and its values differ between projects, so each project needs a mapping in the settings |
| Path rules in the settings | The files carry no line for the binding, so a file that admits no additional key and loses its comments when a program rewrites it keeps its schema | A file moved to another folder loses its schema, and the binding is stored outside the project |
| `_schema`, modeline, then path rules | Canonical records carry a stable contract; a file of a foreign format is bound by a comment, and a rewritten file by its folder | Three routes require explicit precedence |

The binding key itself admits two options:

| Option | Benefit | Cost |
| --- | --- | --- |
| The key `_schema`, fixed by Ekphrasis | No setting | A consumer whose registry binds by another key, as Kleisis and Anagraphe admit, loses its forms |
| **A key named by the setting *Binding key*, `_schema` by default** | Ekphrasis follows the key that the consumer declares | A further setting. Taken |

## Consequences

- An explicit `_schema` value must follow the [grammar of a contract identifier](https://github.com/esther-poniatowski/kleisis/blob/main/specs/schemas/contract-identifier.schema.json), which Kleisis owns and Ekphrasis reads through `@kleisis/registry`. A malformed value is invalid, and its reason is the message of Kleisis.
- When no registry identifier names the declared format, the namespace and the name of the identifier, Ekphrasis leaves the file unbound. When the registry holds another major of that format, Ekphrasis reports an error. A tool may thus register some of its formats only: its other files stay unbound, and the tool reports a wrong identifier when it reads the file.
- If Ekphrasis cannot read a configured registry, it reports an error. If no registry is configured, Ekphrasis leaves every well-formed `_schema` file unbound.
- Ekphrasis does not fall back to a modeline or path rule after reading `_schema`.
- Ekphrasis verifies that the mapped schema declares the same value as the constant of its root `_schema` property.
- A current registry declares `_schema: kleisis:schema-registry@2`. Ekphrasis also reads the numeric markers `schema_version: 1` and `schema_version: 2`. A missing marker, duplicate markers or another value makes the registry invalid.
- Ekphrasis omits the root property of the binding key from the content form. In the consequences above, `_schema` stands for that key. The marker of a registry file stays `_schema`, since the format of Kleisis fixes it.
- The modeline and path rules remain available to files without `_schema`.
- A file matched by a pattern of the setting *Excluded paths* binds to no source. A note skeleton declares the `_schema` of the records created from it, but its placeholders fail that schema. Excluding its folder opens it in the source view, without any change to the skeleton.
- The command *Create instance* writes a modeline only when no path rule binds the new path.
- A registry may map to a schema below any hidden directory. The low-level reader admits an exact registry target and each relative `$ref` reached from an admitted file. The low-level reader refuses every other hidden path, always refuses `.git/` and `.obsidian/`, and refuses paths that leave the vault. ^hidden-schema-resources
