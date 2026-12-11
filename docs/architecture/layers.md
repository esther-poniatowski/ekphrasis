---
tags:
  - architecture
index: "[Architecture](docs/architecture/_index.md)"
aliases:
  - Layers and dependency rule
---
# Layers and dependency rule

Four layers divide the source code of ekphrasis, and each layer depends only on the layers closer to the domain. The domain layer depends on no host application, and on two libraries only, the pure readers of formats that other tools own: the read package `@anagraphe/read` of Anagraphe, which owns the grammar of field paths, logical targets and record identifiers, and the registry package `@kleisis/registry` of Kleisis, which owns the grammar of contract identifiers. The form model and the text of each commit are computed in the domain, so unit tests cover them outside Obsidian. From the domain outward, the four layers are the following:

| Layer | Folder | Responsibility | Admitted dependencies |
| --- | --- | --- | --- |
| Domain | `src/domain/` | Form model built from a schema and an instance, field kinds, matching of field paths against an instance, field links, unfilled values, predefined checkers, issues, scalar styles and text of an edited node | `@anagraphe/read`, `@kleisis/registry` |
| Application | `src/application/` | Ports, use cases (opening a form, committing an edit, creating an instance, validating), model of the settings and their storage by owner | Domain, `@anagraphe/read`, `@elenchos/profile`, `@kleisis/registry` |
| Infrastructure | `src/infrastructure/` | Port implementations that call third-party libraries or Node (e.g. the YAML parser, the JSON Schema validator, the Python process) | Domain, application |
| Adapters | `src/adapters/` | Composition root, and every module that calls the API of Obsidian (e.g. views, commands, settings tab) | All layers |

The dependency rule is enforced by the ESLint configuration `config/tools/eslint.config.mjs`, so an import that breaks the rule fails the lint check, whether it names a module of an outer layer or the barrel of that layer. In the domain and application layers, the check admits only the libraries of the table, so it also forbids the Node built-ins, the YAML parser and the JSON Schema validator there. The check forbids the API of Obsidian, the interface library Preact and the editor library CodeMirror in the infrastructure layer as well. The test `tests/toolchain/layer-rule.test.ts` plants an import of each forbidden kind and expects the check to fail on it.

Two files of the folder `src/` lie outside the four layer folders:

- the error hierarchy `src/errors.ts`, shared by all layers;
- the entry point `src/main.ts`, exporting only the plugin class.

## Features across layers

The code of each feature is divided according to whether it calls the API of Obsidian. The parts that call this API lie in the adapters layer, since no other layer admits this API, and the other parts lie in the inner layers. Each feature is planned to split across the layers as follows:

| Feature | Domain | Application | Infrastructure | Adapters |
| --- | --- | --- | --- | --- |
| [YAML instances](../features/instance-files.md) | Reading of the modeline, matching of path rules, resolution of the schema | Model of the settings, reader of the configured registry through `@kleisis/registry` | — | Registration of the extensions, path rules in the settings tab |
| [Schemas](../features/schemas.md) | Interpretation of a schema with its references and its compositions resolved: kind, rules, unfilled values, conflicts of composed constraints | Ports for loading schemas and for the resources of the registry | Loader of the JSON and YAML schema files reached by `$ref`, through the registry for an absolute URI | — |
| [Field kinds](../features/field-kinds.md) | Derivation of the kind of each field, declaration of a reference and reading of the entries that it names, index of the records bound to a contract | Entries of the records kept by the use case that keeps the index of records, port for reading the entries of a reference | — | One control per kind, refresh of the open forms when the entries of a reference change |
| [Field paths](../features/field-paths.md) | Matching of paths against the instance; the parser and the printer are those of `@anagraphe/read` | — | — | — |
| [Instance creation](../features/instance-creation.md) | Skeleton of a new instance | Use case that creates an instance | — | Commands, choice of the schema and of the path |
| [Form view](../features/form-view.md) | Form model | Use case that opens a form | — | Form view, instructions on demand, rendered values and their queue, source view |
| [Outline](../features/outline.md) | Entries of the outline, names of items, restriction to the entries with issues, search of fields | — | — | Outline view, channel following the active form, move of the form to a field |
| [Saving](../features/saving.md) | Scalar styles, plan of the edits of a commit, expected document | Use case that commits an edit and confirms it by parsing again, session of an open instance, port for the document editor | Text of each scalar, splice into the source text | Commit triggers of the controls, writes through the vault, reaction to changes from outside |
| [Validation](../features/validation.md) | Unfilled values, conversion of the errors of the validator to field paths, predefined checkers, paths of rules, issues | Order of checks, port for the schema validator | JSON Schema validator | Display of issues, command *Validate instance*, rendering of formulas for the checker `latex` |
| [Links](../features/links.md) | Parser and printer of field links, completion of field paths in links | Use case that keeps the index of records through `RepositoryIndex` of `@anagraphe/read`, adapters of the ports of that package, reading of the configuration of Anagraphe, port for resolving the records named by a link, text of a link to a field, port for the link format | — | Events of the vault feeding the index, command *Copy link to field*, opening of an instance at a field, suggestions of field paths, handler of the URIs of ekphrasis |
| [Images](../features/images.md) | Kind of a field holding an image | — | — | Display of the image held by a field, control choosing an image file |
| [Custom checkers](../features/custom-checkers.md) | Recognition of externally implemented rule names | Invocation and conversion of registered checker results, port for the checker runner | Python process and its message protocol | Interpreter and modules in the settings tab, local path resolution and process lifecycle |
| [Setup diagnostic](../features/setup-diagnostic.md) | Defects of glob patterns | Checks of the schemas, of the opened record and of the checkers, model of the report, ports for the vault inspector and the Python probe | Python probe running the library of the checker runner, write permission of a file | Vault inspector, command *Diagnose setup*, report panel and its modal, button of the settings tab |
| [Schema editor](../features/schema-editor.md) | — | Meta-schema of the schema dialect | — | Preview panel, command *Create schema* |
