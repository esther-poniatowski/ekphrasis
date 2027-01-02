---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Configuration
---
# Configuration

A repository configures Ekphrasis in `ekphrasis.yml` with the format `ekphrasis:configuration@1`. Ekphrasis maps the keys of this file to the keys of the plugin. An installer can apply the file without knowing the keys of the plugin.

## Format

The format is published as the JSON Schema [configuration.schema.json](../../specs/schemas/configuration.schema.json), under the absolute `$id` `https://github.com/esther-poniatowski/ekphrasis/specs/schemas/configuration.schema.json`, and exported by the registry of Ekphrasis. The key `_schema`, first in the file, holds `ekphrasis:configuration@1`. Every path of the file is relative to the root of the repository, with segments separated by `/`.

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

*Null as a value* lists the contracts that use [null as an answer](schemas.md#^unfilled-values). The list is empty by default. Before adding a contract, check existing records for bare keys. A bare key and an explicit null yield the same value.

Enter one contract identifier per line under *Null as a value*. Include the major version, as in `onomasia:macro-table@2`. The binding key of the loaded schema declares this identifier through `const`. A modeline or a path rule can also select this schema.

The plugin stores the list under `nullValueContracts` in its data file. Applying `ekphrasis.yml` preserves the list. ^null-value-contracts

Two kinds of value stay outside the file, since they vary from one machine to another: the settings of one machine, such as the Python interpreter of the custom checkers, an absolute path of that machine, and the state of the interface, such as the record that the [outline](outline.md) was placed. The plugin stores both kinds in the local storage that Obsidian keeps for the vault on each machine, under keys prefixed by the identifier of the plugin: `ekphrasis:python-interpreter` and `ekphrasis:outline-placed`. The data file therefore holds the shared settings only, and a repository can track it without recording the values of one machine. ^machine-values

Versions up to 0.6.0 wrote both values into the data file, under the keys `pythonInterpreter` and `outlinePlaced`. When the local storage lacks a value and the data file holds its legacy key, the plugin copies the legacy value into the local storage; when both hold a value, the local storage wins. The plugin never writes these keys into the data file, so its next save of the settings removes them.

## Projection

The projection writes each key present in the file under its setting, and leaves a missing key out, so that the plugin keeps its default. When the plugin reads its data file, a stored setting of malformed form also takes its default, and a notice names it, since the next saved change of a setting overwrites the stored value. Within the overrides of graphs, `node_kinds` and `edge_kinds` become `nodeKinds` and `edgeKinds`, and each override holds `categories`, `nodeKinds` and `edgeKinds`, empty when the file omits them, since the plugin stores each override in that form.

The projection owns the settings of the table above, and no other key of the data file. When the plugin saves its settings, it writes every shared setting, at its default when the file omits it, and no value of the machine. The data file therefore agrees with the projection when each owned setting holds the same value in both, a setting that one side omits counting at its default; the keys that the projection does not own are not compared. A tool that installs the plugin writes the projection into the data file by replacing the owned settings and keeping every other key, and an owned setting that the file omits is removed, so that the plugin takes its default.

The plugin reads its paths relative to the vault, while the file writes them relative to the root of the repository. The root is the vault or one of its folders; the projection prefixes each path of `schema_registry`, `anagraphe_configuration`, `path_rules` and `excluded_paths` with the folder of the root in the vault. A root outside the vault has no projection.

## Implementation

The TypeScript package `@ekphrasis/configuration`, in `packages/configuration`, checks a file against the schema, projects it, compares a data file with a projection and writes a projection into a data file. The package declares the default of each owned setting. The cases of [configuration.yml](../../specs/cases/configuration.yml) fix the verdict of the schema on each document and its projection. The tests of the plugin read every projected setting back through the settings parser of the plugin, compare the defaults of the package with those of the plugin, and check that the data file that the plugin writes back from each projection agrees with it.
