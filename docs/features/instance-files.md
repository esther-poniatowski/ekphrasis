---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - YAML instances
---
# YAML instances

An instance is a YAML file holding one record of a schema, which ekphrasis opens as a form. The instance remains an ordinary YAML file, as the [requirement on machine readability](../requirements.md#^machine-readability) demands, so programs read it without preprocessing.

## Files

A file ending in `.yaml` or `.yml` can hold one YAML record. Ekphrasis registers both extensions in Obsidian. Therefore, these files appear in the file explorer and open in the Ekphrasis view. A schema-bound file opens in the [form view](form-view.md). Because every form derives from a schema, an unbound file opens in the source view. Then, the form view displays three binding routes. They are a logical schema field, a modeline and a path rule. The decision on [plain YAML instances](../adr/plain-yaml-instances.md) establishes the standalone files.

## Extension conflict

Obsidian assigns each extension to the first plugin that registers it, as the [conflict on extensions](../adr/plain-yaml-instances.md#^extension-conflict) records. Therefore, another enabled plugin, such as YAML Editor or YAML Databases, can own `.yaml` or `.yml` before ekphrasis loads. Ekphrasis still loads in that case, and keeps the form reachable by two means:

- a notice states which extensions another plugin owns, and names YAML Editor and YAML Databases as the plugins known to register them;
- the command *Open in ekphrasis* opens the active YAML file in the view of ekphrasis, whichever plugin owns its extension.

The error raised by Obsidian names no owner, so the notice cannot name the plugin actually enabled.

## Schema binding

Ekphrasis binds each record to at most one [schema](schemas.md). Ekphrasis uses the first applicable source:

1. the top-level field of the binding key, whose logical identifier resolves through the configured registry;
2. a modeline comment among the leading comment lines of the file, in the syntax of the YAML language server: `# yaml-language-server: $schema=<path>`;
3. the path rules of the plugin settings, each assigning a schema to the files matched by a glob pattern.

^binding-sources

The setting *Binding key* names the root property of the first source, `_schema` by default. Kleisis lets a repository bind its records by another property. Such a repository names that property in this setting. The key is a property name of letters, digits, `_` and `-`. It opens on a letter or on `_`. The marker of the registry file itself stays `_schema`, since the format of the registry fixes it.

The setting *Excluded paths* removes files from binding before any source is read. A file whose path matches one of its glob patterns binds to no schema, whatever its binding key, its modeline or the path rules state. The file then opens in the source view without an error, and the form view names the matching pattern. Such a file also enters no index of identifiers, so a placeholder identifier collides with no record. The patterns follow the [glob syntax](#^glob-syntax) of the path rules. For example, `templates/**` excludes the skeletons of notes, whose placeholders would fail their schemas.

Kleisis owns the format of the registry: its keys, its versions and its markers. Ekphrasis reads the registry file through the TypeScript reader of Kleisis, `@kleisis/registry`, and uses two of its mappings. The registry key `schemas` relates opaque identifiers to schema paths from the vault root:

```yaml
_schema: kleisis:schema-registry@2
schemas:
  'geonexus:project@1': 'utils/schemas/project.schema.yaml'
```

A registry may add the key `resources`. Each entry relates an absolute `$id` to a vault path. The schema file at that path must declare the same `$id`. A `$ref` by absolute URI resolves through the corresponding entry, as described under [schemas](schemas.md#^absolute-references):

```yaml
_schema: kleisis:schema-registry@2
schemas:
  'vault:note@1': 'schemas/note.schema.yaml'
resources:
  'https://example.org/tool/note@1/base.schema.yaml': '.kleisis/resources/tool/note/base.schema.yaml'
```

Obsidian may omit generated schemas below hidden directories from its indexed file model. Ekphrasis uses a low-level read only for an exact path named under `schemas` or `resources`, or for a relative `$ref` reached from such a file. All other hidden paths remain inaccessible. In particular, Ekphrasis never reads `.git/` or `.obsidian/` through this route, and no resolved path may leave the vault.

The reader of Kleisis decides whether a file is a registry. When the reader rejects the file, Ekphrasis reads no mapping of it, and reports the message of the reader, which names the registry path and the defect.

A record declares the logical identifier rather than the local path:

```yaml
_schema: geonexus:project@1
identity:
  id: example
```

Ekphrasis classifies an explicit identifier before reading any modeline or path rule. The grammar of a contract identifier belongs to Kleisis, and Ekphrasis reads it through the package `@kleisis/registry`:

| Declared identifier | Registry state | Result |
| --- | --- | --- |
| Outside the grammar of a contract identifier | Any | Invalid binding |
| Well formed | No registry configured | Unbound file |
| Well formed | No registered identifier names that format, the namespace and the name of the identifier | Unbound file |
| Well formed | The registry holds another major of that format | Invalid binding |
| Well formed | The identifier maps to a schema | Bound form |

An unbound file opens in the source view without an error. Therefore, files owned by other tools can coexist in the vault. An invalid binding reports a malformed identifier, or a major that the registry does not hold. Whenever `_schema` is present, Ekphrasis applies no modeline or path rule. If Ekphrasis cannot read a configured registry, the setup fails. Ekphrasis also reports an error when the mapped schema declares a different contract.

A modeline path resolves from the folder of the record, following the YAML language server. Ekphrasis reads schemas from the vault only. Therefore, a modeline binds no schema when it names a web address or a path outside the vault. The form view reports that path. The record below uses this compatibility route:

```yaml
# yaml-language-server: $schema=../schemas/question.schema.yaml
id: turbulence-intermittency
status: posed
statement: 'Why does the flatness of $\delta u$ grow as the scale decreases?'
```

Because the modeline begins with `#`, a YAML parser ignores it. The YAML language server reads the same line and suggests values outside Obsidian. Path rules suit a project whose folder layout determines the record type of each file. Each rule pairs a glob pattern with a schema path. Both values start from the vault root. The pattern must match the whole file path and admits five constructions:

| Construction | Matched text |
| --- | --- |
| `*` | Any characters inside one folder name or file name |
| `?` | One character inside one name |
| `**`, as a whole segment | Zero or more folders |
| `{a,b}` | Either alternative, which may itself hold braces |
| `[a-z]`, `[!a-z]` | One character inside the class, or outside it |

^glob-syntax

For example, the pattern `**/{glossary,*.glossary}.yml` matches both `glossary.yml` and `terms/pendulum.glossary.yml`. When several path rules match one file, the first matching rule applies. A rule still missing its pattern or its schema binds no file. The decision on [schema binding](../adr/schema-binding.md) compares the three sources.

## Reading by programs

A program reads an instance with any YAML parser, as a single document. However, the instance may be incomplete, since ekphrasis saves every edit. A field not yet filled holds the null value or one of the [unfilled values](schemas.md#^unfilled-values) declared by the schema. Therefore, a program consuming instances must treat these values as absent data.
