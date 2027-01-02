# ekphrasis

![Maintenance](https://img.shields.io/maintenance/yes/2026)
[![Last Commit](https://img.shields.io/github/last-commit/esther-poniatowski/ekphrasis)](https://github.com/esther-poniatowski/ekphrasis/commits/main)
[![Obsidian](https://img.shields.io/badge/obsidian-%E2%89%A51.8.7-7c3aed)](https://obsidian.md/)
[![TypeScript](https://img.shields.io/badge/typescript-strict-blue)](https://www.typescriptlang.org/)
[![License: GPL](https://img.shields.io/badge/License-GPL--3.0-yellow.svg)](https://opensource.org/licenses/GPL-3.0)

Ekphrasis fills YAML records in Obsidian through forms generated from their JSON Schemas, and saves each edit into the YAML file.

---

## Overview

The specifications of a project are usually recorded in YAML files, so that programs can check them. Each file is an instance of a record type, with fields, admitted values and rules. Authors typically fill these files from templates, whose comments hold the guidance. The rules are then checked by scripts, once the file is written.

With Ekphrasis, each YAML file bound to a schema is displayed as a form built from that schema. Each field is filled through a control suited to its kind, its instructions display on demand, and its issues display as soon as it is edited. The YAML file remains the only source: each edit changes only the edited value, so programs can still read an ordinary YAML file.

The motivation and the approach of the plugin are developed in the [project overview](docs/overview.md). The needs left unmet by other plugins are assessed in the [review of existing plugins](docs/references/_index.md).

---

## Features

- [ ] **Form initialization**: a command creates a new YAML file from a schema, with default values filled and required choices left unfilled, as specified for [instance creation](docs/features/instance-creation.md).
- [ ] **Form view**: each field is filled in place, with its instructions and examples on demand and collapsible groups, in the [form view](docs/features/form-view.md).
- [ ] **Field kinds**: labels, choices, dates, durations, references to the entries of other records, Markdown lines and paragraphs, LaTeX formulas, lists, tables, trees and directed graphs each receive a control of their own, listed under [field kinds](docs/features/field-kinds.md).
- [x] **Outline**: the structure of the instance is displayed in a side panel, where any field can be reached and the fields with issues are marked, as specified for the [outline](docs/features/outline.md).
- [ ] **Validation**: each field, the whole instance, relations between fields and conditions on other fields are checked by rules declared in the schema, as specified for [validation](docs/features/validation.md).
- [ ] **Custom checkers**: rules implemented in Python are registered in the plugin and invoked from schemas, as [custom checkers](docs/features/custom-checkers.md).
- [ ] **Progressive saving**: each edit is saved without a submission step, and changes only the edited value, as specified for [saving](docs/features/saving.md).
- [ ] **Schema editor**: schemas and their versions are created and modified through a form, in the [schema editor](docs/features/schema-editor.md).

A feature is checked once every step labelled with that feature is checked in the [roadmap](TODO.md).

---

## Quick start

To fill a record, the record type must be declared by a schema, and this schema must be registered in the configured registry. The new record can then be created by the command *Create instance*. The syntax below belongs to features still open in the [roadmap](TODO.md).

A versioned glossary-term contract with three content fields is declared in the schema `schemas/term.schema.yaml`:

```yaml
$schema: https://json-schema.org/draft/2020-12/schema
$id: term.schema.yaml
title: glossary term
type: object
required: [_schema, id, label, gloss]
properties:
  _schema: {const: 'example:term@1'}
  id:
    type: string
    x-kind: label
    description: the identifier of the term in kebab case
    pattern: '^[a-z0-9]+(-[a-z0-9]+)*$'
  label:
    type: string
    description: the preferred form of the term
  gloss:
    type: string
    x-kind: markdown-line
    description: the definition of the term; write it in one sentence
    x-rules:
      - check: word-count
        max: 30
```

In the configured registry, the logical identifier is mapped to the schema file:

```yaml
_schema: kleisis:schema-registry@2
schemas:
  'example:term@1': 'schemas/term.schema.yaml'
```

That identifier is declared in the file `glossary/entropy.yaml`, which opens as a form:

```yaml
_schema: example:term@1
id:
label:
gloss:
```

The three fields are reported as missing until they are filled. Once filled, the field `gloss` is reported as invalid whenever it exceeds thirty words.

---

## Documentation

| Topic | Purpose |
| --- | --- |
| [Installation](docs/guide/installation.md) | guides the author in installing the plugin in a vault |
| [Filling a form](docs/guide/filling-forms.md) | guides the author in creating a record from a schema and filling its fields |
| [Writing a schema](docs/guide/writing-schemas.md) | guides the author in declaring a record type, with its instructions and its rules |
| [Features](docs/features/_index.md) | specifies the syntax and the behaviour of each feature |
| [Architecture](docs/architecture/_index.md) | locates the module responsible for a behaviour |
| [Architecture decisions](docs/adr/_index.md) | records the constraint that fixed each design choice |

Every note of the documentation is registered in the [documentation index](docs/_index.md).

---

## Contributing

The development setup and the commit conventions are described in the [contribution guidelines](CONTRIBUTING.md).

---

## Acknowledgments

### Authors

**Author**: @esther-poniatowski

For academic use, citations in several formats, such as APA and BibTeX, can be generated from the [citation metadata](CITATION.cff) with the GitHub feature "Cite this repository".

### Packages of related tools

Three formats owned by other tools of the same author are read through the TypeScript packages of these tools, and Ekphrasis holds no copy of their rules. Each package is bundled into `main.js`, so the installed plugin requires none of these tools. The layers that may import each package are fixed by the [layer rule](docs/architecture/layers.md).

- **[`@anagraphe/read`](https://github.com/esther-poniatowski/anagraphe)**: read package of Anagraphe. It supplies the grammar of field paths, logical targets and record identifiers, the index of records, and the reading of `anagraphe.yml`. The specification versions implemented by the bundled package are written at each build under the key `anagrapheRead` of the file `manifest.json`.
- **[`@kleisis/registry`](https://github.com/esther-poniatowski/kleisis)**: registry package of Kleisis, which owns the grammar of contract identifiers.
- **[`@elenchos/profile`](https://github.com/esther-poniatowski/elenchos)**: findings profile of Elenchos, which resolves the location of a custom checker issue and checks the SARIF logs of findings routes.

### Third-party dependencies

- **[Obsidian API](https://github.com/obsidianmd/obsidian-api)**: interface between the plugin and Obsidian.
- **[yaml](https://eemeli.org/yaml/)**: YAML parser that preserves comments, scalar styles and source ranges.
- **[Preact](https://preactjs.com/)**: interface library of the form view.
- **[Ajv](https://ajv.js.org/)**: JSON Schema validator for draft 2020-12.
- **[ajv-formats](https://github.com/ajv-validator/ajv-formats)**: formats of JSON Schema for Ajv, such as `date` and `email`.
- **[CodeMirror YAML mode](https://github.com/codemirror/lang-yaml)**: YAML language mode of the source view.

---

## License

This project is licensed under the terms of the [GNU General Public License v3.0](LICENSE) or later.
