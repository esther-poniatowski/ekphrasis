---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - YAML instances
---
# YAML instances

An instance is a YAML file holding one record of a schema, opened as a form by ekphrasis. The instance remains an ordinary YAML file, as the [requirement on machine readability](../requirements.md#^machine-readability) demands, so it can be read by programs without preprocessing.

## Files

A file ending in `.yaml` or `.yml` can hold one YAML record. Both extensions are registered in Obsidian by Ekphrasis. Therefore, these files appear in the file explorer and open in the Ekphrasis view. A schema-bound file opens in the [form view](form-view.md). Because every form derives from a schema, an unbound file opens in the source view. In the form view of such a file, three binding routes are displayed: a logical schema field, a modeline and a path rule. The standalone files are established by the decision on [plain YAML instances](../adr/plain-yaml-instances.md).

## Extension conflict

Each extension is assigned by Obsidian to the first plugin that registers it, as the [conflict on extensions](../adr/plain-yaml-instances.md#^extension-conflict) records. Therefore, `.yaml` or `.yml` can be owned by another enabled plugin, such as YAML Editor or YAML Databases, before ekphrasis loads. Ekphrasis still loads in that case, and the form stays reachable by two means:

- the extensions owned by another plugin are stated in a notice, which names YAML Editor and YAML Databases as the plugins known to register them;
- the active YAML file can be opened in the view of ekphrasis by the command *Open in ekphrasis*, whichever plugin owns its extension.

The plugin actually enabled cannot be named in the notice, since the error raised by Obsidian names no owner.

## Schema binding

Each record is bound to at most one [schema](schemas.md), through the first applicable source:

1. the top-level field of the binding key, whose logical identifier resolves through the configured registry;
2. a modeline comment among the leading comment lines of the file, in the syntax of the YAML language server: `# yaml-language-server: $schema=<path>`;
3. the path rules of the plugin settings, each assigning a schema to the files matched by a glob pattern.

^binding-sources

The root property of the first source is named by the setting *Binding key*, `_schema` by default. Kleisis lets a repository bind its records by another property. For such a repository, that property must be named in this setting. The key must be a property name of letters, digits, `_` and `-`, and must open on a letter or on `_`. The marker of the registry file itself stays `_schema`, since the format of the registry fixes it.

Files are removed from binding by the setting *Excluded paths*, before any source is read. A file whose path matches one of the glob patterns of this setting is bound to no schema, whatever its binding key, its modeline or the path rules state. The file then opens in the source view without an error, and the matching pattern is named in the form view. Such a file also enters no index of identifiers, so a placeholder identifier collides with no record. The patterns follow the [glob syntax](#^glob-syntax) of the path rules. For example, the skeletons of notes, whose placeholders would fail their schemas, are excluded by the pattern `templates/**`.

The format of the registry is owned by Kleisis: its keys, its versions and its markers. The registry file is read through the TypeScript reader of Kleisis, `@kleisis/registry`, and two of its mappings are used by Ekphrasis. Opaque identifiers are related to schema paths from the vault root by the registry key `schemas`:

```yaml
_schema: kleisis:schema-registry@2
schemas:
  'geonexus:project@1': 'utils/schemas/project.schema.yaml'
```

The key `resources` may be added to a registry. Each of its entries relates an absolute `$id` to a vault path. The schema file at that path must declare the same `$id`. A `$ref` by absolute URI resolves through the corresponding entry, as described under [schemas](schemas.md#^absolute-references):

```yaml
_schema: kleisis:schema-registry@2
schemas:
  'vault:note@1': 'schemas/note.schema.yaml'
resources:
  'https://example.org/tool/note@1/base.schema.yaml': '.kleisis/resources/tool/note/base.schema.yaml'
```

Generated schemas below hidden directories may be omitted by Obsidian from its indexed file model. A low-level read is used by Ekphrasis only for an exact path named under `schemas` or `resources`, for a relative `$ref` reached from such a file, or for the record registry that the [configuration of Anagraphe](links.md#field-links-by-identifier) names. All other hidden paths remain inaccessible. In particular, neither `.git/` nor `.obsidian/` is ever read through this route, and no resolved path may leave the vault.

Whether a file is a registry is decided by the reader of Kleisis. When the reader rejects the file, no mapping of the file is read, and Ekphrasis reports the message of the reader, which names the registry path and the defect.

Under the binding key, a record must name the logical identifier rather than the local path:

```yaml
_schema: geonexus:project@1
identity:
  id: example
```

An explicit identifier is classified before any modeline or path rule is read. The grammar of a contract identifier belongs to Kleisis, and is read through the package `@kleisis/registry`:

| Declared identifier | Registry state | Result |
| --- | --- | --- |
| Outside the grammar of a contract identifier | Any | Invalid binding |
| Well formed | No registry configured | Unbound file |
| Well formed | No registered identifier names that format, the namespace and the name of the identifier | Unbound file |
| Well formed | The registry holds another major of that format | Invalid binding |
| Well formed | The identifier maps to a schema | Bound form |

An unbound file opens in the source view without an error. Therefore, files owned by other tools can coexist in the vault. A malformed identifier, or a major that the registry does not hold, is reported as an invalid binding. Whenever `_schema` is present, no modeline or path rule is applied. If a configured registry cannot be read, the setup fails. An error is also reported when the mapped schema declares a different contract.

A modeline path resolves from the folder of the record, following the YAML language server. Schemas are read from the vault only. Therefore, no schema is bound by a modeline that names a web address or a path outside the vault, and that path is reported in the form view. The record below uses this compatibility route:

```yaml
# yaml-language-server: $schema=../schemas/question.schema.yaml
id: turbulence-intermittency
status: posed
statement: 'Why does the flatness of $\delta u$ grow as the scale decreases?'
```

Since the modeline begins with `#`, it is ignored by a YAML parser. The same line is read by the YAML language server, which suggests values outside Obsidian. Path rules should be used in a project whose folder layout determines the record type of each file. Each rule pairs a glob pattern with a schema path, and both values must start from the vault root. The pattern must match the whole file path and admits six constructions:

| Construction | Matched text |
| --- | --- |
| `*` | Any characters inside one folder name or file name |
| `?` | One character inside one name |
| `**`, as a whole segment | Zero or more folders, or the whole remaining path at the end of the pattern |
| `{a,b}` | Either alternative, which may itself hold braces |
| `[a-z]`, `[!a-z]` | One character inside the class, or outside it |
| `\` before a character | That character, read literally |

^glob-syntax

For example, the pattern `**/{glossary,*.glossary}.yml` matches both `glossary.yml` and `terms/pendulum.glossary.yml`. When several path rules match one file, the first matching rule applies. No file is bound by a rule still missing its pattern or its schema. The three sources are compared in the decision on [schema binding](../adr/schema-binding.md).

## Reading by programs

The record is read by a YAML parser as a single document. The record may be incomplete, since every edit is saved. An unanswered field can be absent or hold an [unfilled value](schemas.md#^unfilled-values). To read the record, interpret null according to the contract.
