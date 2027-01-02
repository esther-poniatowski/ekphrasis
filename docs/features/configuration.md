---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Configuration
---
# Configuration

Ekphrasis is configured for a repository in the file `ekphrasis.yml`, written in the format `ekphrasis:configuration@1`. The keys of this file are mapped by Ekphrasis to the keys of the plugin, so the file can be applied by an installer that does not know the keys of the plugin.

## Format

The format is published as the JSON Schema [configuration.schema.json](../../specs/schemas/configuration.schema.json), under the absolute `$id` `https://github.com/esther-poniatowski/ekphrasis/specs/schemas/configuration.schema.json`, and exported by the registry of Ekphrasis. The format is named by the key `_schema`, written first in the file, and the value of this key must be `ekphrasis:configuration@1`. Every path of the file must be written relative to the root of the repository, with segments separated by `/`.

| Key | Setting | Holds |
| --- | --- | --- |
| `schema_registry` | `schemaRegistry` | the schema registry mapping each contract to its schema file |
| `binding_key` | `bindingKey` | the root property through which a record names its contract, `_schema` by default |
| `anagraphe_configuration` | `anagrapheConfiguration` | the configuration `anagraphe.yml` of the repository, which names its record registry and its identity, as the [links](links.md) state |
| `path_rules` | `pathRules` | the rules binding the records that name no contract, each a glob `pattern` and a `schema` file |
| `excluded_paths` | `excludedPaths` | the globs of the files that bind to no schema |
| `commit_delay` | `commitDelay` | the pause of typing after which a text control commits its value, from 250 to 10000 milliseconds |
| `custom_checker_timeout` | `customCheckerTimeout` | the longest call of a custom checker, from 100 to 120000 milliseconds |
| `custom_checkers` | `customCheckers` | the [custom checkers](custom-checkers.md), each with its `name`, `module` and `function`, and its optional `schemas` and `arguments` |
| `primary_view_command` | `primaryViewCommand` | the arguments that generate one view selected by a target |
| `post_creation_command` | `postCreationCommand` | the arguments run after a record is created |
| `graph_presentation_overrides` | `graphPresentationOverrides` | the overrides of the presentation of graphs, each for one `profile` and `version`, with its `layouts`, `categories`, `node_kinds` and `edge_kinds` |

The contracts that use [null as an answer](schemas.md#^unfilled-values) are listed in the setting *Null as a value*. The list is empty by default. Before adding a contract, check existing records for bare keys, since a bare key and an explicit null yield the same value.

Enter one contract identifier per line under *Null as a value*. Include the major version, as in `onomasia:macro-table@2`. This identifier is declared by the loaded schema, as the `const` of its binding key. This schema can also be selected by a modeline or a path rule.

The list is stored under the key `nullValueContracts` of the data file of the plugin, and is preserved when `ekphrasis.yml` is applied. ^null-value-contracts

Two kinds of value stay outside the file, since they vary from one machine to another: the settings of one machine, such as the Python interpreter of the custom checkers, an absolute path of that machine, and the state of the interface, such as the record that the [outline](outline.md) was placed. Both kinds are stored in the local storage that Obsidian keeps for the vault on each machine, under keys prefixed by the identifier of the plugin: `ekphrasis:python-interpreter` and `ekphrasis:outline-placed`. Therefore, only the shared settings are held in the data file, which can be tracked in a repository without recording the values of one machine. ^machine-values

In versions up to 0.6.0, both values were written into the data file, under the keys `pythonInterpreter` and `outlinePlaced`. When the local storage lacks a value and the data file holds its legacy key, the legacy value is copied into the local storage; when both hold a value, the value of the local storage is used. These keys are never written into the data file, so they are removed at the next save of the settings.

## Projection

Each key present in the file is written by the projection under its setting. A missing key is left out, so that its setting keeps the default of the plugin. When the plugin reads its data file, a stored setting of malformed form also takes its default, whereas a malformed path rule, custom checker or graph override is dropped alone. Each is named in a notice, since the stored value is overwritten by the next saved change of a setting. Within the overrides of graphs, `node_kinds` and `edge_kinds` become `nodeKinds` and `edgeKinds`, and each override holds `categories`, `nodeKinds` and `edgeKinds`, empty when the file omits them, since each override is stored by the plugin in that form.

Among the keys of the data file, only the settings of the table above are owned by the projection. When the plugin saves its settings, every shared setting is written, at its default when the file omits it, and no value of the machine is written. The data file therefore agrees with the projection when each owned setting holds the same value in both, a setting that one side omits counting at its default; the keys that the projection does not own are not compared. A tool that installs the plugin writes the projection into the data file: the owned settings are replaced, every other key is kept, and an owned setting that the file omits is removed, so that the plugin takes its default.

Paths are read by the plugin relative to the vault, whereas they are written in the file relative to the root of the repository. Therefore, each path of `schema_registry`, `anagraphe_configuration`, `path_rules` and `excluded_paths` is prefixed by the projection with the folder of the root in the vault. The root must be the vault or one of its folders, since a root outside the vault has no projection.

## Implementation

A file is checked against the schema and projected by the TypeScript package `@ekphrasis/configuration`, in `packages/configuration`. The same package compares a data file with a projection, merges a projection into the content of a data file, and declares the default of each owned setting. The verdict of the schema on each document and the projection of that document are fixed by the cases of [configuration.yml](../../specs/cases/configuration.yml). In the tests of the plugin, every projected setting is read back through the settings parser of the plugin, and the defaults of the package are compared with those of the plugin. The tests also check that the data file written back by the plugin from each projection agrees with that projection.
